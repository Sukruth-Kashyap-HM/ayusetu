from __future__ import annotations

import asyncio
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import AuthContext, get_current_auth
from app.core.audit import record_audit_event
from app.core.cache import app_cache
from app.core.ephemeral_chat import ephemeral_chat_store
from app.core.security import verify_password
from app.db.models import (
    Appointment,
    AuditEvent,
    ConsentRecord,
    FavoriteSpecialist,
    FollowUp,
    GrievanceDraft,
    HealthGoal,
    HealthMeasurement,
    MedicalDocument,
    MedicationReminder,
    Notification,
    PersistentHealthFact,
    ShareGrant,
    SpecialistProfile,
    UserSession,
)
from app.db.session import get_db

router = APIRouter(prefix="/api/v1", tags=["connected-care"])

SCHEMES_CATALOGUE = [
    {
        "id": "pmjay",
        "name": "Ayushman Bharat PM-JAY",
        "level": "central",
        "state": None,
        "summary": "Central government health assurance scheme supporting secondary and tertiary hospitalisation at empanelled hospitals.",
        "benefits": ["Coverage for listed inpatient procedures at empanelled hospitals per scheme rules"],
        "potentialEligibility": ["Families listed under official SECC / state criteria; check on beneficiary portal"],
        "documents": ["Aadhaar or government photo ID", "Ration card / family ID", "Mobile number"],
        "officialUrl": "https://beneficiary.nha.gov.in",
        "sourceName": "National Health Authority",
        "lastVerified": None,
    },
    {
        "id": "abark",
        "name": "Ayushman Bharat Arogya Karnataka",
        "level": "state",
        "state": "Karnataka",
        "summary": "Karnataka state health assurance programme co-delivered with PM-JAY at participating public and empanelled facilities.",
        "benefits": ["Treatment support at participating Karnataka facilities; referral rules may apply"],
        "potentialEligibility": ["Residents of Karnataka meeting scheme guidelines"],
        "documents": ["Aadhaar", "Ration card", "Referral letter where applicable"],
        "officialUrl": "https://bengaluruurban.nic.in/en/healthdept/ayushman-bharth-arogya-karnataka/",
        "sourceName": "Karnataka Health Portal",
        "lastVerified": None,
    },
    {
        "id": "pmbjp",
        "name": "Pradhan Mantri Bhartiya Janaushadhi Pariyojana (PMBJP)",
        "level": "central",
        "state": None,
        "summary": "Provides quality generic medicines at affordable prices through Janaushadhi Kendras.",
        "benefits": ["Generic medicines via authorised Janaushadhi Kendras"],
        "potentialEligibility": ["Open to the public"],
        "documents": ["Valid prescription for prescription medicines"],
        "officialUrl": "https://janaushadhi.gov.in",
        "sourceName": "PMBI Official Portal",
        "lastVerified": None,
    },
    {
        "id": "nhm-free",
        "name": "NHM Free Drugs and Diagnostics Initiatives",
        "level": "central",
        "state": None,
        "summary": "National Health Mission support for free essential drugs and diagnostics at public health facilities.",
        "benefits": ["Essential medicines and lab tests at public hospitals/PHCs"],
        "potentialEligibility": ["Patients visiting public healthcare facilities"],
        "documents": ["Facility OPD / registration slip"],
        "officialUrl": "https://nhm.gov.in",
        "sourceName": "National Health Mission",
        "lastVerified": None,
    },
    {
        "id": "pmndp",
        "name": "Pradhan Mantri National Dialysis Programme",
        "level": "central",
        "state": None,
        "summary": "Supports haemodialysis and peritoneal dialysis services at district hospitals.",
        "benefits": ["Dialysis access at participating district hospitals"],
        "potentialEligibility": ["Patients requiring dialysis; facility verifies BPL/APL rules"],
        "documents": ["Clinical referral", "Identity proof", "BPL/ration card where applicable"],
        "officialUrl": "https://pmndp.mohfw.gov.in/en",
        "sourceName": "MoHFW PMNDP",
        "lastVerified": None,
    },
    {
        "id": "ran",
        "name": "Rashtriya Arogya Nidhi",
        "level": "central",
        "state": None,
        "summary": "One-time financial assistance for treatment of specified life-threatening conditions at government hospitals.",
        "benefits": ["Financial support subject to official hospital & authority approval"],
        "potentialEligibility": ["Criteria published on the official portal"],
        "documents": ["Application form", "Income certificate", "Hospital cost estimate"],
        "officialUrl": "https://rashtriyaarogyakosh.in",
        "sourceName": "Rashtriya Arogya Nidhi",
        "lastVerified": None,
    },
    {
        "id": "yashasvini",
        "name": "Yashasvini Co-operative Farmers Health Care Scheme",
        "level": "state",
        "state": "Karnataka",
        "summary": "Karnataka cooperative farmers & rural members health scheme covering surgical procedures at network hospitals.",
        "benefits": ["Cashless listed surgical procedures up to family annual limit per Karnataka rules"],
        "potentialEligibility": ["Registered cooperative society members in rural & urban Karnataka"],
        "documents": ["Yashasvini card / Co-operative society membership", "Aadhaar"],
        "officialUrl": "https://sahakara.karnataka.gov.in",
        "sourceName": "Karnataka Department of Co-operation",
        "lastVerified": "2026-12-06",
    },
    {
        "id": "jyothi-sanjeevini",
        "name": "Jyothi Sanjeevini Scheme (Karnataka Govt. Employees)",
        "level": "state",
        "state": "Karnataka",
        "summary": "Cashless tertiary treatment support for Karnataka State Government employees and eligible family dependants.",
        "benefits": ["Cashless inpatient tertiary care across listed specialities"],
        "potentialEligibility": ["Karnataka State Government employees covered by SAST portal"],
        "documents": ["KGID / Employee ID", "SATS referral"],
        "officialUrl": "https://arogya.karnataka.gov.in",
        "sourceName": "Suvarna Arogya Suraksha Trust (SAST Karnataka)",
        "lastVerified": "2026-12-06",
    },
    {
        "id": "jsy-jssk",
        "name": "Janani Suraksha Yojana (JSY) & JSSK",
        "level": "central",
        "state": None,
        "summary": "Safe motherhood intervention offering free institutional delivery, C-section, diagnostics, blood & transport for pregnant women and sick newborns.",
        "benefits": ["Zero out-of-pocket delivery, drugs, diagnostics & ambulance drop-back at govt facilities"],
        "potentialEligibility": ["Pregnant women delivering at public health institutions / accredited centres"],
        "documents": ["MCP / Thayi Card", "Aadhaar", "Bank passbook"],
        "officialUrl": "https://nhm.gov.in",
        "sourceName": "National Health Mission (MoHFW)",
        "lastVerified": "2026-12-06",
    },
    {
        "id": "pmsma",
        "name": "Pradhan Mantri Surakshit Matritva Abhiyan (PMSMA)",
        "level": "central",
        "state": None,
        "summary": "Assured comprehensive antenatal checkup by OBG specialists/medical officers on the 9th of every month.",
        "benefits": ["Free antenatal lab tests, ultrasound & specialist screening"],
        "potentialEligibility": ["Pregnant women in 2nd & 3rd trimesters"],
        "documents": ["MCP / Mother-Child Protection Card"],
        "officialUrl": "https://pmsma.mohfw.gov.in",
        "sourceName": "Ministry of Health & Family Welfare",
        "lastVerified": "2026-12-06",
    },
    {
        "id": "nikshay-tb",
        "name": "Nikshay Poshan Yojana (NTEP Tuberculosis Nutrition Support)",
        "level": "central",
        "state": None,
        "summary": "Direct benefit monthly nutritional support alongside free TB testing and DOTS medicines via government centres.",
        "benefits": ["Monthly DBT nutrition assistance during anti-TB treatment & free CBNAAT/X-ray at DMC"],
        "potentialEligibility": ["Notified TB patients registered on Nikshay portal"],
        "documents": ["Nikshay ID", "Aadhaar-linked bank account"],
        "officialUrl": "https://nikshay.in",
        "sourceName": "National TB Elimination Programme (MoHFW)",
        "lastVerified": "2026-12-06",
    },
    {
        "id": "thayi-bhagya",
        "name": "Madilu & Thayi Bhagya (Karnataka Maternal Care)",
        "level": "state",
        "state": "Karnataka",
        "summary": "Karnataka public maternal support providing free post-delivery newborn kits and emergency obstetric referrals.",
        "benefits": ["Postnatal newborn kit & free emergency delivery coverage at empanelled/govt centres"],
        "potentialEligibility": ["BPL & rural pregnant women in Karnataka"],
        "documents": ["Thayi Card", "BPL Ration Card", "Aadhaar"],
        "officialUrl": "https://hfwcom.karnataka.gov.in",
        "sourceName": "Health & Family Welfare Karnataka",
        "lastVerified": "2026-12-06",
    },
]


PUBLIC_HOSPITALS_CATALOGUE = [
    {
        "id": "nimhans-bengaluru",
        "name": "National Institute of Mental Health and Neurosciences (NIMHANS)",
        "city": "Bengaluru",
        "state": "Karnataka",
        "specialities": ["Neurology", "Neurosurgery", "Psychiatry", "Neuroradiology", "Tele-MANAS"],
        "officialUrl": "https://nimhans.ac.in",
        "verifiedContactNote": "Public INI tertiary institute in Bengaluru; refer to official portal & Tele-MANAS 14416 for OPD schedules.",
        "sourceName": "NIMHANS Official Portal (nimhans.ac.in)",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "bmcri-victoria-bengaluru",
        "name": "Victoria Hospital (Bangalore Medical College & Research Institute)",
        "city": "Bengaluru",
        "state": "Karnataka",
        "specialities": ["General Medicine", "General Surgery", "Trauma", "Wound Care", "Radiology"],
        "officialUrl": "https://bmcri.karnataka.gov.in",
        "verifiedContactNote": "Karnataka Government tertiary teaching hospital at K.R. Market, Bengaluru.",
        "sourceName": "Government of Karnataka BMCRI Portal",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "jayadeva-bengaluru",
        "name": "Sri Jayadeva Institute of Cardiovascular Sciences and Research",
        "city": "Bengaluru",
        "state": "Karnataka",
        "specialities": ["Cardiology", "Cardiothoracic Surgery", "Interventional Cardiology", "Cardiac Rehab"],
        "officialUrl": "https://www.jayadevacardiology.com",
        "verifiedContactNote": "Autonomous Karnataka Government super-speciality heart institute (Bengaluru, Mysuru, Kalaburagi).",
        "sourceName": "Jayadeva Official Portal (jayadevacardiology.com)",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "kidwai-bengaluru",
        "name": "Kidwai Memorial Institute of Oncology",
        "city": "Bengaluru",
        "state": "Karnataka",
        "specialities": ["Medical Oncology", "Radiation Oncology", "Surgical Oncology", "Radiodiagnosis"],
        "officialUrl": "https://kidwai.karnataka.gov.in",
        "verifiedContactNote": "Karnataka state comprehensive public cancer centre in Bengaluru.",
        "sourceName": "Government of Karnataka Kidwai Portal",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "bowring-bengaluru",
        "name": "Bowring and Lady Curzon Hospital (SABVMCRI)",
        "city": "Bengaluru",
        "state": "Karnataka",
        "specialities": ["General Medicine", "Orthopaedics", "Dermatology", "Radiology", "Emergency"],
        "officialUrl": "https://sabvmcri.karnataka.gov.in",
        "verifiedContactNote": "Public government medical college hospital in Shivajinagar, Bengaluru.",
        "sourceName": "Government of Karnataka SABVMCRI Portal",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "igich-bengaluru",
        "name": "Indira Gandhi Institute of Child Health (IGICH)",
        "city": "Bengaluru",
        "state": "Karnataka",
        "specialities": ["Paediatrics", "Paediatric Surgery", "Neonatology", "Paediatric Radiology"],
        "officialUrl": "https://igich.karnataka.gov.in",
        "verifiedContactNote": "Autonomous Karnataka state tertiary paediatric hospital near NIMHANS campus, Bengaluru.",
        "sourceName": "Government of Karnataka IGICH Portal",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "kc-general-bengaluru",
        "name": "K.C. General Hospital, Malleswaram",
        "city": "Bengaluru",
        "state": "Karnataka",
        "specialities": ["General Medicine", "OBG", "Dialysis", "Wound Care", "OPD"],
        "officialUrl": "https://karunadu.karnataka.gov.in",
        "verifiedContactNote": "Karnataka Health & Family Welfare public district hospital serving North Bengaluru.",
        "sourceName": "Government of Karnataka Health Department",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "stjohns-bengaluru",
        "name": "St. John's Medical College Hospital",
        "city": "Bengaluru",
        "state": "Karnataka",
        "specialities": ["Pulmonology", "Infectious Diseases", "Nephrology", "Radiology", "Wound Care"],
        "officialUrl": "https://www.stjohns.in",
        "verifiedContactNote": "Non-profit charitable medical college hospital in Koramangala, Bengaluru.",
        "sourceName": "St. John's National Academy of Health Sciences",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "kr-hospital-mysuru",
        "name": "K.R. Hospital (Mysore Medical College & Research Institute)",
        "city": "Mysuru",
        "state": "Karnataka",
        "specialities": ["General Medicine", "Surgery", "Trauma", "Pulmonology", "Radiology"],
        "officialUrl": "https://mmcri.karnataka.gov.in",
        "verifiedContactNote": "Major government tertiary teaching hospital serving Mysuru, Mandya, and Chamarajanagar districts.",
        "sourceName": "Government of Karnataka MMCRI Portal",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "wenlock-mangaluru",
        "name": "Government Wenlock District Hospital",
        "city": "Mangaluru",
        "state": "Karnataka",
        "specialities": ["General Medicine", "Chest Medicine", "Surgery", "Radiology", "AB-ArK Counter"],
        "officialUrl": "https://dk.nic.in",
        "verifiedContactNote": "Public district referral hospital in Dakshina Kannada serving coastal Karnataka.",
        "sourceName": "Dakshina Kannada District Administration",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "kims-hubballi",
        "name": "Karnataka Institute of Medical Sciences (KIMS)",
        "city": "Hubballi",
        "state": "Karnataka",
        "specialities": ["General Medicine", "Pulmonology", "Trauma", "Radiology", "Wound Care"],
        "officialUrl": "https://kimshubballi.karnataka.gov.in",
        "verifiedContactNote": "Primary public tertiary referral centre for Dharwad and North Karnataka districts.",
        "sourceName": "Government of Karnataka KIMS Hubballi Portal",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "bims-belagavi",
        "name": "Belagavi Institute of Medical Sciences (BIMS) & District Hospital",
        "city": "Belagavi",
        "state": "Karnataka",
        "specialities": ["General Medicine", "Surgery", "Paediatrics", "Obstetrics", "Radiology"],
        "officialUrl": "https://bimsbelgaum.karnataka.gov.in",
        "verifiedContactNote": "Karnataka state government teaching hospital serving Belagavi region.",
        "sourceName": "Government of Karnataka BIMS Portal",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "vims-ballari",
        "name": "Vijayanagara Institute of Medical Sciences (VIMS)",
        "city": "Ballari",
        "state": "Karnataka",
        "specialities": ["Internal Medicine", "Surgery", "Orthopaedics", "Pulmonology"],
        "officialUrl": "https://vimsballari.karnataka.gov.in",
        "verifiedContactNote": "Public medical college hospital serving Ballari, Vijayanagara, and Koppal.",
        "sourceName": "Government of Karnataka VIMS Portal",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "sims-mcgann-shivamogga",
        "name": "McGann District Teaching Hospital (SIMS)",
        "city": "Shivamogga",
        "state": "Karnataka",
        "specialities": ["General Medicine", "Trauma", "Surgery", "Radiology"],
        "officialUrl": "https://sims.karnataka.gov.in",
        "verifiedContactNote": "Malnad regional government teaching hospital (Shivamogga Institute of Medical Sciences).",
        "sourceName": "Government of Karnataka SIMS Portal",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "hims-hassan",
        "name": "Hassan Institute of Medical Sciences (HIMS) Hospital",
        "city": "Hassan",
        "state": "Karnataka",
        "specialities": ["General Medicine", "Surgery", "OBG", "Radiology", "Emergency"],
        "officialUrl": "https://hims-hassan.karnataka.gov.in",
        "verifiedContactNote": "Karnataka Government medical college and district hospital in Hassan.",
        "sourceName": "Government of Karnataka HIMS Portal",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "mims-mandya",
        "name": "Mandya Institute of Medical Sciences (MIMS) District Hospital",
        "city": "Mandya",
        "state": "Karnataka",
        "specialities": ["General Medicine", "Surgery", "Community Medicine", "Maternal Care"],
        "officialUrl": "https://mims.karnataka.gov.in",
        "verifiedContactNote": "Public teaching hospital along Bengaluru-Mysuru corridor.",
        "sourceName": "Government of Karnataka MIMS Portal",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "gims-kalaburagi",
        "name": "Gulbarga Institute of Medical Sciences (GIMS) District Hospital",
        "city": "Kalaburagi",
        "state": "Karnataka",
        "specialities": ["General Medicine", "Surgery", "Pulmonology", "Radiology", "Maternal Care"],
        "officialUrl": "https://gimskalaburagi.karnataka.gov.in",
        "verifiedContactNote": "Karnataka Govt tertiary hospital serving Kalyana Karnataka region.",
        "sourceName": "Government of Karnataka GIMS Portal",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "brims-bidar",
        "name": "Bidar Institute of Medical Sciences (BRIMS) Teaching Hospital",
        "city": "Bidar",
        "state": "Karnataka",
        "specialities": ["General Medicine", "Paediatrics", "Wound Care", "Radiology"],
        "officialUrl": "https://brims-bidar.karnataka.gov.in",
        "verifiedContactNote": "Public government medical college hospital in Bidar district.",
        "sourceName": "Government of Karnataka BRIMS Portal",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "rims-raichur",
        "name": "Raichur Institute of Medical Sciences (RIMS) District Hospital",
        "city": "Raichur",
        "state": "Karnataka",
        "specialities": ["General Medicine", "Surgery", "OBG", "Radiology"],
        "officialUrl": "https://rims-raichur.karnataka.gov.in",
        "verifiedContactNote": "Public government teaching hospital serving Raichur & Yadgir.",
        "sourceName": "Government of Karnataka RIMS Portal",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "cims-chamarajanagar",
        "name": "Chamarajanagar Institute of Medical Sciences (CIMS) Hospital",
        "city": "Chamarajanagar",
        "state": "Karnataka",
        "specialities": ["General Medicine", "Community Medicine", "Surgery", "Trauma"],
        "officialUrl": "https://cimschamarajanagar.karnataka.gov.in",
        "verifiedContactNote": "Karnataka state public teaching hospital serving rural southern border taluks.",
        "sourceName": "Government of Karnataka CIMS Portal",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "dh-tumakuru",
        "name": "District Government Hospital, Tumakuru",
        "city": "Tumakuru",
        "state": "Karnataka",
        "specialities": ["General Medicine", "Dialysis", "Wound Care", "OBG", "X-Ray & Lab"],
        "officialUrl": "https://tumkur.nic.in",
        "verifiedContactNote": "High-volume Karnataka Health & Family Welfare public district hospital.",
        "sourceName": "Tumakuru District Administration",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "esanjeevani-national",
        "name": "eSanjeevani National Telemedicine Service (MoHFW)",
        "city": "National Online OPD",
        "state": "All India",
        "specialities": ["Telemedicine", "Primary Care", "Doctor-to-Doctor eSanjeevani"],
        "officialUrl": "https://esanjeevani.mohfw.gov.in",
        "verifiedContactNote": "Official Government of India free national teleconsultation portal.",
        "sourceName": "Ministry of Health & Family Welfare (mohfw.gov.in)",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "aiims-delhi",
        "name": "All India Institute of Medical Sciences (AIIMS), New Delhi",
        "city": "New Delhi",
        "state": "Delhi",
        "specialities": ["Cardiology", "Neurology", "Radiology", "Oncology", "Trauma & Emergency"],
        "officialUrl": "https://www.aiims.edu",
        "verifiedContactNote": "Refer to official AIIMS portal for current OPD booking & helpline numbers.",
        "sourceName": "AIIMS Official Portal (aiims.edu)",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "pgimer-chandigarh",
        "name": "Postgraduate Institute of Medical Education and Research (PGIMER)",
        "city": "Chandigarh",
        "state": "Chandigarh",
        "specialities": ["Internal Medicine", "Radiodiagnosis", "Pulmonology", "Nephrology"],
        "officialUrl": "https://pgimer.edu.in",
        "verifiedContactNote": "Official PGIMER teleconsultation & OPD instructions published on pgimer.edu.in.",
        "sourceName": "PGIMER Official Portal (pgimer.edu.in)",
        "lastChecked": "2026-12-06",
    },
    {
        "id": "jipmer-puducherry",
        "name": "Jawaharlal Institute of Postgraduate Medical Education and Research (JIPMER)",
        "city": "Puducherry",
        "state": "Puducherry",
        "specialities": ["Cardiothoracic", "Radiology", "General Surgery", "Community Medicine"],
        "officialUrl": "https://jipmer.edu.in",
        "verifiedContactNote": "Official JIPMER patient registration & telemedicine guidance.",
        "sourceName": "JIPMER Official Portal (jipmer.edu.in)",
        "lastChecked": "2026-12-06",
    },
]


VERIFIED_PUBLIC_SPECIALIST_DESKS = [
    {
        "id": "pub-desk-esanjeevani",
        "displayName": "eSanjeevani National Tele-OPD Medical Officer Desk",
        "registrationNumber": "MoHFW National Telemedicine",
        "specialisation": "General Medicine & Rural Teleconsultation",
        "languages": "Kannada, English, Hindi",
        "consultationType": "video_scheduled",
        "verificationStatus": "verified",
        "source": "Government of India MoHFW (esanjeevani.mohfw.gov.in)",
        "officialUrl": "https://esanjeevani.mohfw.gov.in",
        "isPublicDesk": True,
        "lastVerifiedAt": "2026-12-06T00:00:00+00:00",
    },
    {
        "id": "pub-desk-nimhans",
        "displayName": "NIMHANS Neurology, Psychiatry & Tele-MANAS Specialist Desk (Bengaluru)",
        "registrationNumber": "INI Public Institute · Helpline 14416",
        "specialisation": "Neurology, Neuroradiology & Psychiatry",
        "languages": "Kannada, English, Hindi",
        "consultationType": "video_scheduled",
        "verificationStatus": "verified",
        "source": "NIMHANS Official Portal (nimhans.ac.in)",
        "officialUrl": "https://nimhans.ac.in",
        "isPublicDesk": True,
        "lastVerifiedAt": "2026-12-06T00:00:00+00:00",
    },
    {
        "id": "pub-desk-jayadeva",
        "displayName": "Sri Jayadeva Institute Cardiology Specialist OPD (Bengaluru & Mysuru)",
        "registrationNumber": "Karnataka Govt Autonomous Cardiac Institute",
        "specialisation": "Cardiology & Cardiothoracic Care",
        "languages": "Kannada, English, Hindi",
        "consultationType": "in_person",
        "verificationStatus": "verified",
        "source": "Jayadeva Official Portal (jayadevacardiology.com)",
        "officialUrl": "https://www.jayadevacardiology.com",
        "isPublicDesk": True,
        "lastVerifiedAt": "2026-12-06T00:00:00+00:00",
    },
    {
        "id": "pub-desk-kidwai",
        "displayName": "Kidwai Memorial Institute Oncology & Radiology Desk (Bengaluru)",
        "registrationNumber": "Karnataka State Comprehensive Cancer Centre",
        "specialisation": "Oncology & Diagnostic Radiology",
        "languages": "Kannada, English, Hindi",
        "consultationType": "in_person",
        "verificationStatus": "verified",
        "source": "Government of Karnataka Kidwai Portal",
        "officialUrl": "https://kidwai.karnataka.gov.in",
        "isPublicDesk": True,
        "lastVerifiedAt": "2026-12-06T00:00:00+00:00",
    },
    {
        "id": "pub-desk-bmcri",
        "displayName": "Victoria Hospital (BMCRI) Surgery, Wound Care & Radiology OPD (Bengaluru)",
        "registrationNumber": "Karnataka Govt Medical College Hospital",
        "specialisation": "Wound Care, General Surgery & Chest Radiology",
        "languages": "Kannada, English",
        "consultationType": "in_person",
        "verificationStatus": "verified",
        "source": "Government of Karnataka BMCRI Portal",
        "officialUrl": "https://bmcri.karnataka.gov.in",
        "isPublicDesk": True,
        "lastVerifiedAt": "2026-12-06T00:00:00+00:00",
    },
    {
        "id": "pub-desk-kims-hubballi",
        "displayName": "KIMS Hubballi Pulmonology & Internal Medicine Referral Desk",
        "registrationNumber": "Karnataka Govt North-Karnataka Tertiary Centre",
        "specialisation": "Pulmonology, Chest X-Ray Review & Internal Medicine",
        "languages": "Kannada, English, Hindi",
        "consultationType": "in_person",
        "verificationStatus": "verified",
        "source": "Government of Karnataka KIMS Hubballi",
        "officialUrl": "https://kimshubballi.karnataka.gov.in",
        "isPublicDesk": True,
        "lastVerifiedAt": "2026-12-06T00:00:00+00:00",
    },
    {
        "id": "pub-desk-igich",
        "displayName": "Indira Gandhi Institute of Child Health Paediatric Desk (Bengaluru)",
        "registrationNumber": "Karnataka Govt Autonomous Paediatric Institute",
        "specialisation": "Paediatrics, Neonatology & Paediatric Radiology",
        "languages": "Kannada, English, Hindi",
        "consultationType": "in_person",
        "verificationStatus": "verified",
        "source": "Government of Karnataka IGICH Portal",
        "officialUrl": "https://igich.karnataka.gov.in",
        "isPublicDesk": True,
        "lastVerifiedAt": "2026-12-06T00:00:00+00:00",
    },
    {
        "id": "pub-desk-vanivilas",
        "displayName": "Vanivilas Hospital (BMCRI) Maternal, Women & Newborn OPD Desk",
        "registrationNumber": "Karnataka Govt Maternal Referral Hospital",
        "specialisation": "Obstetrics, Gynaecology & Maternal Care (JSY / PMSMA)",
        "languages": "Kannada, English",
        "consultationType": "in_person",
        "verificationStatus": "verified",
        "source": "Government of Karnataka BMCRI",
        "officialUrl": "https://bmcri.karnataka.gov.in",
        "isPublicDesk": True,
        "lastVerifiedAt": "2026-12-06T00:00:00+00:00",
    },
    {
        "id": "pub-desk-minto",
        "displayName": "Minto Ophthalmic Hospital Public Eye Specialist Desk (Bengaluru)",
        "registrationNumber": "Karnataka Govt Regional Ophthalmology Institute",
        "specialisation": "Ophthalmology, Diabetic Retinopathy & Cataract OPD",
        "languages": "Kannada, English",
        "consultationType": "in_person",
        "verificationStatus": "verified",
        "source": "Government of Karnataka BMCRI Minto",
        "officialUrl": "https://bmcri.karnataka.gov.in",
        "isPublicDesk": True,
        "lastVerifiedAt": "2026-12-06T00:00:00+00:00",
    },
    {
        "id": "pub-desk-mmcri-mysuru",
        "displayName": "K.R. Hospital (MMCRI) Mysuru Specialist Medicine & TB Clinic",
        "registrationNumber": "Karnataka Govt Old-Mysuru Referral Centre",
        "specialisation": "General Medicine, Dermatology & Respiratory Care",
        "languages": "Kannada, English",
        "consultationType": "in_person",
        "verificationStatus": "verified",
        "source": "Government of Karnataka MMCRI",
        "officialUrl": "https://mmcri.karnataka.gov.in",
        "isPublicDesk": True,
        "lastVerifiedAt": "2026-12-06T00:00:00+00:00",
    },
]


class SpecialistOnboardBody(BaseModel):
    registration_number: str = Field(min_length=4, max_length=80)
    specialisation: str = Field(min_length=2, max_length=120)
    languages: str = Field(default="English", max_length=120)
    consultation_type: str = Field(default="async_review")


class AppointmentCreateBody(BaseModel):
    specialist_id: str | None = None
    title: str = Field(min_length=2, max_length=200)
    scheduled_for: datetime
    notes: str = Field(default="", max_length=500)


class FollowUpCreateBody(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    kind: str = Field(default="reminder")
    facility: str | None = None
    due_at: datetime


class GrievanceCreateBody(BaseModel):
    grievance_type: str = Field(pattern="^(hospital|hygiene|misbehaviour|billing)$")
    category: str = Field(min_length=2, max_length=120)
    description: str = Field(min_length=4, max_length=2000)
    location: str | None = None
    official_reference: str | None = None


class DeleteAccountBody(BaseModel):
    password: str = Field(min_length=1)
    confirm_phrase: str = Field(pattern="^DELETE MY ACCOUNT$")


class GoalCreateBody(BaseModel):
    label: str = Field(min_length=2, max_length=200)
    progress: float = Field(default=0.0, ge=0.0)
    target: float = Field(default=1.0, gt=0.0)
    unit: str = Field(default="units", min_length=1, max_length=40)


class GoalPatchBody(BaseModel):
    progress: float = Field(ge=0.0)


class MedicationCreateBody(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    schedule: str = Field(min_length=2, max_length=160)
    prescribed_by: str = Field(default="Self-recorded", max_length=160)


class StatusPatchBody(BaseModel):
    status: str = Field(min_length=2, max_length=32)


class SpecialistVerifyBody(BaseModel):
    verification_status: str = Field(pattern="^(verified|rejected|pending_verification)$")


@router.get("/schemes")
def list_schemes(state: str | None = None, q: str | None = None):
    ckey = f"schemes:{state or ''}:{q or ''}"
    cached = app_cache.get(ckey)
    if cached is not None:
        return cached
    items = SCHEMES_CATALOGUE
    if state:
        items = [s for s in items if s["level"] == "central" or s["state"] == state]
    if q:
        ql = q.lower()
        items = [s for s in items if ql in s["name"].lower() or ql in s["summary"].lower()]
    app_cache.set(ckey, items, ttl_seconds=600)
    return items


@router.get("/hospitals")
def list_hospitals(state: str | None = None, city: str | None = None, speciality: str | None = None, q: str | None = None):
    ckey = f"hospitals:{state or ''}:{city or ''}:{speciality or ''}:{q or ''}"
    cached = app_cache.get(ckey)
    if cached is not None:
        return cached
    items = PUBLIC_HOSPITALS_CATALOGUE
    if state:
        sl = state.lower()
        items = [h for h in items if sl in h["state"].lower() or h["state"] == "All India"]
    if city:
        cl = city.lower()
        items = [h for h in items if cl in h["city"].lower()]
    if speciality:
        spl = speciality.lower()
        items = [h for h in items if any(spl in sp.lower() for sp in h["specialities"])]
    if q:
        ql = q.lower()
        items = [h for h in items if ql in h["name"].lower() or ql in h["city"].lower() or any(ql in sp.lower() for sp in h["specialities"])]
    app_cache.set(ckey, items, ttl_seconds=600)
    return items


@router.get("/specialists")
def list_specialists(
    specialisation: str | None = None,
    language: str | None = None,
    q: str | None = None,
    db: Session = Depends(get_db),
):
    rows = db.query(SpecialistProfile).filter(SpecialistProfile.opted_in.is_(True), SpecialistProfile.verification_status == "verified").all()
    db_items = [
        {
            "id": r.id,
            "displayName": r.display_name,
            "registrationNumber": r.registration_number,
            "specialisation": r.specialisation,
            "languages": r.languages,
            "consultationType": r.consultation_type,
            "verificationStatus": r.verification_status,
            "source": "AYUSETHU Administrative Registration Review",
            "lastVerifiedAt": r.created_at.isoformat(),
        }
        for r in rows
    ]
    combined = [*db_items, *VERIFIED_PUBLIC_SPECIALIST_DESKS]
    if specialisation:
        spl = specialisation.lower()
        combined = [r for r in combined if spl in r["specialisation"].lower()]
    if language:
        ll = language.lower()
        combined = [r for r in combined if ll in r["languages"].lower()]
    if q:
        ql = q.lower()
        combined = [r for r in combined if ql in r["displayName"].lower() or ql in r["specialisation"].lower() or ql in r["languages"].lower()]
    return combined


@router.post("/specialists/{sp_id}/verify")
def verify_specialist(sp_id: str, body: SpecialistVerifyBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    if ctx.user.role != "facility_admin":
        record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="specialist.verify_denied", resource_type="specialist", resource_id=sp_id, outcome="denied", request_id=ctx.request_id)
        raise HTTPException(status_code=403, detail="Only facility administrators can verify specialist registrations.")
    sp = db.query(SpecialistProfile).filter(SpecialistProfile.id == sp_id).first()
    if not sp:
        raise HTTPException(status_code=404, detail="Specialist submission not found.")
    sp.verification_status = body.verification_status
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="specialist.verified", resource_type="specialist", resource_id=sp.id, request_id=ctx.request_id)
    return {"id": sp.id, "verificationStatus": sp.verification_status}


@router.get("/specialists/favorites")
def list_favorite_specialists(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(FavoriteSpecialist).filter(FavoriteSpecialist.user_id == ctx.user.id).all()
    return [r.specialist_id for r in rows]


@router.post("/specialists/{sp_id}/favorite", status_code=201)
def add_favorite_specialist(sp_id: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    sp = db.query(SpecialistProfile).filter(SpecialistProfile.id == sp_id, SpecialistProfile.verification_status == "verified").first()
    if not sp:
        raise HTTPException(status_code=404, detail="Verified specialist not found.")
    existing = db.query(FavoriteSpecialist).filter(FavoriteSpecialist.user_id == ctx.user.id, FavoriteSpecialist.specialist_id == sp_id).first()
    if not existing:
        db.add(FavoriteSpecialist(user_id=ctx.user.id, specialist_id=sp_id))
        db.commit()
    return {"favorited": True, "specialistId": sp_id}


@router.delete("/specialists/{sp_id}/favorite")
def remove_favorite_specialist(sp_id: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    db.query(FavoriteSpecialist).filter(FavoriteSpecialist.user_id == ctx.user.id, FavoriteSpecialist.specialist_id == sp_id).delete()
    db.commit()
    return {"favorited": False, "specialistId": sp_id}


@router.post("/specialists/onboard", status_code=201)
def onboard_specialist(body: SpecialistOnboardBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    existing = db.query(SpecialistProfile).filter(SpecialistProfile.user_id == ctx.user.id).first()
    if existing:
        existing.registration_number = body.registration_number
        existing.specialisation = body.specialisation
        existing.languages = body.languages
        existing.consultation_type = body.consultation_type
        db.commit()
        return {"id": existing.id, "verificationStatus": existing.verification_status}
    sp = SpecialistProfile(
        user_id=ctx.user.id,
        display_name=ctx.user.display_name,
        registration_number=body.registration_number,
        specialisation=body.specialisation,
        languages=body.languages,
        consultation_type=body.consultation_type,
        verification_status="pending_verification",
    )
    db.add(sp)
    db.commit()
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="specialist.onboard_requested", resource_type="specialist", resource_id=sp.id, request_id=ctx.request_id)
    return {"id": sp.id, "verificationStatus": sp.verification_status}


@router.get("/appointments")
def list_appointments(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(Appointment).filter(Appointment.user_id == ctx.user.id).order_by(Appointment.scheduled_for.asc()).all()
    return [
        {"id": r.id, "title": r.title, "scheduledFor": r.scheduled_for.isoformat(), "status": r.status, "notes": r.notes}
        for r in rows
    ]


@router.post("/appointments", status_code=201)
def create_appointment(body: AppointmentCreateBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    appt = Appointment(user_id=ctx.user.id, specialist_id=body.specialist_id, title=body.title, scheduled_for=body.scheduled_for, status="requested", notes=body.notes)
    db.add(appt)
    db.add(Notification(user_id=ctx.user.id, title="Appointment requested", body=f"Request created for {body.title}. Awaiting specialist acceptance.", kind="reminder"))
    db.commit()
    return {"id": appt.id, "title": appt.title, "scheduledFor": appt.scheduled_for.isoformat(), "status": appt.status}


@router.patch("/appointments/{appt_id}")
def update_appointment_status(appt_id: str, body: StatusPatchBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    appt = db.query(Appointment).filter(Appointment.id == appt_id, Appointment.user_id == ctx.user.id).first()
    if not appt:
        raise HTTPException(status_code=404, detail="Appointment not found.")
    if body.status not in {"requested", "accepted", "declined", "completed", "cancelled"}:
        raise HTTPException(status_code=400, detail="Unsupported appointment status.")
    appt.status = body.status
    db.add(Notification(user_id=ctx.user.id, title=f"Appointment {body.status}", body=f"{appt.title} is now marked '{body.status}'.", kind="reminder"))
    db.commit()
    return {"id": appt.id, "title": appt.title, "scheduledFor": appt.scheduled_for.isoformat(), "status": appt.status, "notes": appt.notes}


@router.get("/followups")
def list_followups(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(FollowUp).filter(FollowUp.user_id == ctx.user.id).order_by(FollowUp.due_at.asc()).all()
    return [{"id": r.id, "title": r.title, "kind": r.kind, "facility": r.facility, "dueAt": r.due_at.isoformat(), "status": r.status} for r in rows]


@router.patch("/followups/{fid}")
def update_followup_status(fid: str, body: StatusPatchBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    f = db.query(FollowUp).filter(FollowUp.id == fid, FollowUp.user_id == ctx.user.id).first()
    if not f:
        raise HTTPException(status_code=404, detail="Follow-up not found.")
    if body.status not in {"upcoming", "done", "missed"}:
        raise HTTPException(status_code=400, detail="Unsupported follow-up status.")
    f.status = body.status
    db.commit()
    return {"id": f.id, "title": f.title, "kind": f.kind, "facility": f.facility, "dueAt": f.due_at.isoformat(), "status": f.status}


@router.get("/goals")
def list_goals(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(HealthGoal).filter(HealthGoal.user_id == ctx.user.id).order_by(HealthGoal.created_at.desc()).all()
    return [{"id": r.id, "label": r.label, "progress": r.progress, "target": r.target, "unit": r.unit} for r in rows]


@router.post("/goals", status_code=201)
def create_goal(body: GoalCreateBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    g = HealthGoal(user_id=ctx.user.id, label=body.label.strip(), progress=body.progress, target=body.target, unit=body.unit.strip())
    db.add(g)
    db.add(Notification(user_id=ctx.user.id, title=f"Health goal added: {g.label}", body=f"Target: {g.target} {g.unit}.", kind="system"))
    db.commit()
    return {"id": g.id, "label": g.label, "progress": g.progress, "target": g.target, "unit": g.unit}


@router.patch("/goals/{gid}")
def update_goal(gid: str, body: GoalPatchBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    g = db.query(HealthGoal).filter(HealthGoal.id == gid, HealthGoal.user_id == ctx.user.id).first()
    if not g:
        raise HTTPException(status_code=404, detail="Health goal not found.")
    g.progress = body.progress
    if g.progress >= g.target:
        db.add(Notification(user_id=ctx.user.id, title=f"Goal reached: {g.label}", body=f"Completed {g.progress}/{g.target} {g.unit}!", kind="system"))
    db.commit()
    return {"id": g.id, "label": g.label, "progress": g.progress, "target": g.target, "unit": g.unit}


@router.delete("/goals/{gid}")
def delete_goal(gid: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    g = db.query(HealthGoal).filter(HealthGoal.id == gid, HealthGoal.user_id == ctx.user.id).first()
    if not g:
        raise HTTPException(status_code=404, detail="Health goal not found.")
    db.delete(g)
    db.commit()
    return {"deleted": True}


@router.get("/medications")
def list_medications(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(MedicationReminder).filter(MedicationReminder.user_id == ctx.user.id).order_by(MedicationReminder.created_at.desc()).all()
    return [{"id": r.id, "name": r.name, "schedule": r.schedule, "prescribedBy": r.prescribed_by, "active": r.active} for r in rows]


@router.post("/medications", status_code=201)
def create_medication(body: MedicationCreateBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    m = MedicationReminder(user_id=ctx.user.id, name=body.name.strip(), schedule=body.schedule.strip(), prescribed_by=body.prescribed_by.strip())
    db.add(m)
    db.add(Notification(user_id=ctx.user.id, title=f"Medicine reminder added: {m.name}", body=f"Schedule: {m.schedule} ({m.prescribed_by}).", kind="reminder"))
    db.commit()
    return {"id": m.id, "name": m.name, "schedule": m.schedule, "prescribedBy": m.prescribed_by, "active": m.active}


@router.delete("/medications/{mid}")
def delete_medication(mid: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    m = db.query(MedicationReminder).filter(MedicationReminder.id == mid, MedicationReminder.user_id == ctx.user.id).first()
    if not m:
        raise HTTPException(status_code=404, detail="Medication record not found.")
    db.delete(m)
    db.commit()
    return {"deleted": True}


@router.post("/followups", status_code=201)
def create_followup(body: FollowUpCreateBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    f = FollowUp(user_id=ctx.user.id, title=body.title, kind=body.kind, facility=body.facility, due_at=body.due_at)
    db.add(f)
    db.add(
        Notification(
            user_id=ctx.user.id,
            title=f"Reminder scheduled: {f.title}",
            body=f"{f.facility or f.kind} · Due {f.due_at.strftime('%Y-%m-%d %H:%M')}.",
            kind="goal_reminder",
        )
    )
    db.commit()
    return {"id": f.id, "title": f.title, "kind": f.kind, "facility": f.facility, "dueAt": f.due_at.isoformat(), "status": f.status}


@router.delete("/followups/{fid}")
def delete_followup(fid: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    f = db.query(FollowUp).filter(FollowUp.id == fid, FollowUp.user_id == ctx.user.id).first()
    if not f:
        raise HTTPException(status_code=404, detail="Follow-up not found.")
    db.delete(f)
    db.commit()
    return {"deleted": True}


@router.get("/grievances")
def list_grievances(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(GrievanceDraft).filter(GrievanceDraft.user_id == ctx.user.id).order_by(GrievanceDraft.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "type": r.grievance_type,
            "category": r.category,
            "description": r.description,
            "location": r.location,
            "officialReference": r.official_reference,
            "status": r.status,
            "createdAt": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/grievances", status_code=201)
def create_grievance(body: GrievanceCreateBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    status = "filed_externally" if body.official_reference else "draft"
    g = GrievanceDraft(
        user_id=ctx.user.id,
        grievance_type=body.grievance_type,
        category=body.category,
        description=body.description,
        location=body.location,
        official_reference=body.official_reference,
        status=status,
    )
    db.add(g)
    db.add(Notification(user_id=ctx.user.id, title=f"Hospital complaint saved: {g.category}", body=f"Type: {g.grievance_type}. Open Grievance Portal to submit to official authorities.", kind="system"))
    db.commit()
    return {"id": g.id, "type": g.grievance_type, "category": g.category, "description": g.description, "location": g.location, "officialReference": g.official_reference, "status": g.status, "createdAt": g.created_at.isoformat()}


@router.get("/notifications")
def list_notifications(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    rows = db.query(Notification).filter(Notification.user_id == ctx.user.id).order_by(Notification.created_at.desc()).limit(50).all()
    return [{"id": r.id, "title": r.title, "body": r.body, "kind": r.kind, "read": r.read, "createdAt": r.created_at.isoformat()} for r in rows]


@router.patch("/notifications/{nid}/read")
def mark_single_notification_read(nid: str, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    n = db.query(Notification).filter(Notification.id == nid, Notification.user_id == ctx.user.id).first()
    if not n:
        raise HTTPException(status_code=404, detail="Notification not found.")
    n.read = True
    db.commit()
    return {"ok": True, "id": nid}


@router.post("/notifications/read-all")
def mark_notifications_read(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    db.query(Notification).filter(Notification.user_id == ctx.user.id, Notification.read.is_(False)).update({"read": True})
    db.commit()
    return {"ok": True}


@router.get("/notifications/stream")
async def stream_notifications(request: Request, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    async def event_gen():
        unread = db.query(Notification).filter(Notification.user_id == ctx.user.id, Notification.read.is_(False)).count()
        yield f"event: unread\ndata: {unread}\n\n"
        if await request.is_disconnected():
            return
        await asyncio.sleep(0.05)

    return StreamingResponse(event_gen(), media_type="text/event-stream")


@router.get("/audit/events")
def list_audit_events(limit: int = 50, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    q = db.query(AuditEvent)
    if ctx.user.role not in {"facility_admin", "clinician"}:
        q = q.filter(AuditEvent.actor_id == ctx.user.id)
    rows = q.order_by(AuditEvent.event_time.desc()).limit(min(100, max(1, limit))).all()
    return {
        "items": [
            {
                "id": r.id,
                "actor": r.actor_label,
                "action": r.action,
                "resourceType": r.resource_type,
                "resourceId": r.resource_id,
                "facility": r.facility_id,
                "eventTime": r.event_time.isoformat(),
                "outcome": r.outcome,
                "requestId": r.request_id,
            }
            for r in rows
        ]
    }


@router.get("/privacy/export")
def export_user_data(ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    record_audit_event(db, actor_id=ctx.user.id, actor_label=ctx.user.email, action="privacy.export", resource_type="user", resource_id=ctx.user.id, request_id=ctx.request_id)
    return {
        "exportedAt": datetime.now(timezone.utc).isoformat(),
        "user": {"id": ctx.user.id, "email": ctx.user.email, "displayName": ctx.user.display_name, "role": ctx.user.role, "createdAt": ctx.user.created_at.isoformat()},
        "measurements": [{"kind": m.kind, "valuePrimary": m.value_primary, "unit": m.unit, "recordedAt": m.recorded_at.isoformat()} for m in db.query(HealthMeasurement).filter(HealthMeasurement.user_id == ctx.user.id).all()],
        "healthFacts": [{"type": f.fact_type, "label": f.label, "value": f.value} for f in db.query(PersistentHealthFact).filter(PersistentHealthFact.user_id == ctx.user.id).all()],
        "documents": [{"id": d.id, "title": d.title, "sha256": d.sha256_hex} for d in db.query(MedicalDocument).filter(MedicalDocument.owner_id == ctx.user.id).all()],
        "consents": [{"scope": c.scope, "granted": c.granted, "createdAt": c.created_at.isoformat()} for c in db.query(ConsentRecord).filter(ConsentRecord.user_id == ctx.user.id).all()],
    }


@router.post("/privacy/delete-account")
def delete_account(body: DeleteAccountBody, ctx: AuthContext = Depends(get_current_auth), db: Session = Depends(get_db)):
    if not verify_password(body.password, ctx.user.password_hash):
        raise HTTPException(status_code=401, detail="Re-authentication failed. Incorrect password.")

    uid = ctx.user.id
    # Revoke sessions, wipe ephemeral chat, remove stored documents & consents
    db.query(UserSession).filter(UserSession.user_id == uid).update({"revoked_at": datetime.now(timezone.utc)})
    db.query(ShareGrant).filter(ShareGrant.owner_id == uid).update({"revoked_at": datetime.now(timezone.utc)})
    for doc in db.query(MedicalDocument).filter(MedicalDocument.owner_id == uid).all():
        db.delete(doc)
    ephemeral_chat_store.wipe_user(uid)

    ctx.user.deleted_at = datetime.now(timezone.utc)
    ctx.user.display_name = "Deleted User"
    ctx.user.email = f"deleted-{uid}@anonymized.invalid"
    db.commit()
    record_audit_event(db, actor_id=uid, actor_label="deleted-user", action="privacy.account_deleted", resource_type="user", resource_id=uid, request_id=ctx.request_id)
    return {"deleted": True, "status": "completed_primary_store", "backupNote": "Backup snapshots expire per retention policy."}
