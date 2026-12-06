import * as React from 'react'
import { api } from '@/services/api/endpoints'
import { isApiConfigured } from '@/lib/env'
import { useUiStore, type Locale } from '@/stores/ui'

/** Instant zero-latency bilingual lookup so key headings, buttons, and empty states translate offline cleanly too. */
const STATIC_UI_MAP: Record<'hi' | 'kn', Record<string, string>> = {
  hi: {
    'Simple Health Tools': 'सरल स्वास्थ्य उपकरण',
    'Health Scans & Simple Helper': 'हेल्थ स्कैन और सरल सहायक',
    'Take or upload a wound photo for real U-Net check': 'रियल U-Net जांच के लिए घाव की फ़ोटो लें या अपलोड करें',
    'Real DenseNet X-ray heatmap + simple explanation': 'रियल DenseNet एक्स-रे हीटमैप + सरल व्याख्या',
    'Zoom, brightness & measure DICOM or scan files': 'DICOM या स्कैन फ़ाइलों को ज़ूम, ब्राइटनेस और माप के साथ देखें',
    'Ask health questions in simple everyday language': 'सरल रोज़मर्रा की भाषा में स्वास्थ्य प्रश्न पूछें',
    'No blood pressure saved yet.': 'अभी तक कोई रक्तचाप (BP) सहेजा नहीं गया है।',
    'No blood sugar reading saved yet.': 'अभी तक कोई ब्लड शुगर रीडिंग सहेजी नहीं गई है।',
    'Store prescriptions, lab slips, and X-ray reports safely in one place.': 'प्रिस्क्रिप्शन, लैब स्लिप और एक्स-रे रिपोर्ट एक सुरक्षित स्थान पर रखें।',
    'Browse Directory': 'निर्देशिका देखें',
    'View Govt. Schemes': 'सरकारी योजनाएँ देखें',
    'Manage Visits': 'विज़िट प्रबंधित करें',
    'Security & Privacy': 'सुरक्षा और गोपनीयता',
    'Add Reading': 'रीडिंग जोड़ें',
    'Save Reading': 'रीडिंग सहेजें',
    'PDF Summary': 'PDF सारांश',
    'Add Goal': 'लक्ष्य जोड़ें',
    'Add goal': 'लक्ष्य जोड़ें',
    'Save Reminder': 'अनुस्मारक सहेजें',
    'No health goals added yet.': 'अभी तक कोई स्वास्थ्य लक्ष्य नहीं जोड़ा गया है।',
    'No medication reminders saved. Never alter doses without consulting your doctor.': 'कोई दवा अनुस्मारक सहेजा नहीं गया है। डॉक्टर की सलाह के बिना खुराक कभी न बदलें।',
    'No appointments requested yet': 'अभी तक कोई अपॉइंटमेंट अनुरोध नहीं किया गया है',
    'Save Appointment Request': 'अपॉइंटमेंट अनुरोध सहेजें',
    'Upload Document': 'दस्तावेज़ अपलोड करें',
    'Open / Preview': 'खोलें / प्रीव्यू देखें',
    'Download (Decrypt)': 'डाउनलोड (डिक्रिप्ट)',
    'Share Link': 'लिंक साझा करें',
    'Delete': 'हटाएँ',
    'Email Decrypted Copy (SMTP)': 'डिक्रिप्टेड कॉपी ईमेल करें (SMTP)',
    'Send via SMTP': 'SMTP द्वारा भेजें',
    'Download & Compose Gmail': 'डाउनलोड करें और Gmail में लिखें',
    'Run Real Chest X-Ray AI Analysis': 'रियल छाती एक्स-रे AI विश्लेषण चलाएँ',
    'Run Real Wound Check': 'रियल घाव जांच चलाएँ',
    'Open Portal': 'पोर्टल खोलें',
    'Print / Save Card': 'कार्ड प्रिंट / सहेजें',
    'Save Health Passport': 'हेल्थ पासपोर्ट सहेजें',
    'Blood Group': 'रक्त समूह (Blood Group)',
    'Emergency Contact': 'आपातकालीन संपर्क',
    'Known Allergies': 'ज्ञात एलर्जी',
    'Health Goals & Medication Records': 'स्वास्थ्य लक्ष्य और दवा रिकॉर्ड',
    'Goal Calendar & Interval Reminders': 'लक्ष्य कैलेंडर और अंतराल अनुस्मारक',
    'Save Scheduled Reminder': 'शेड्यूल्ड रिमाइंडर सहेजें',
    'Upcoming Scheduled Reminders': 'आगामी शेड्यूल्ड रिमाइंडर',
    'All': 'सभी',
    'Submit': 'जमा करें',
    'Cancel': 'रद्द करें',
    'Save': 'सहेजें',
    'Loading…': 'लोड हो रहा है…',
    'Doctor Consultation': 'डॉक्टर परामर्श',
    'Sign in with an AYUSETHU account to save health goals.': 'स्वास्थ्य लक्ष्य सहेजने के लिए अपने आयुसेतु खाते से साइन इन करें।',
  },
  kn: {
    'Simple Health Tools': 'ಸರಳ ಆರೋಗ್ಯ ಸಾಧನಗಳು',
    'Health Scans & Simple Helper': 'ಆರೋಗ್ಯ ಸ್ಕ್ಯಾನ್ ಮತ್ತು ಸರಳ ಸಹಾಯಕ',
    'Take or upload a wound photo for real U-Net check': 'ನೈಜ U-Net ಪರಿಶೀಲನೆಗಾಗಿ ಗಾಯದ ಫೋಟೋ ತೆಗೆಯಿರಿ ಅಥವಾ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ',
    'Real DenseNet X-ray heatmap + simple explanation': 'ನೈಜ DenseNet ಎಕ್ಸ್-ರೇ ಹೀಟ್‌ಮ್ಯಾಪ್ + ಸರಳ ವಿವರಣೆ',
    'Zoom, brightness & measure DICOM or scan files': 'DICOM ಅಥವಾ ಸ್ಕ್ಯಾನ್ ಫೈಲ್‌ಗಳನ್ನು ಜೂಮ್, ಪ್ರಕಾಶ ಮತ್ತು ಅಳತೆಯೊಂದಿಗೆ ವೀಕ್ಷಿಸಿ',
    'Ask health questions in simple everyday language': 'ದೈನಂದಿನ ಸರಳ ಭಾಷೆಯಲ್ಲಿ ಆರೋಗ್ಯ ಪ್ರಶ್ನೆಗಳನ್ನು ಕೇಳಿ',
    'No blood pressure saved yet.': 'ಇನ್ನೂ ಯಾವುದೇ ರಕ್ತದೊತ್ತಡ (BP) ಉಳಿಸಲಾಗಿಲ್ಲ.',
    'No blood sugar reading saved yet.': 'ಇನ್ನೂ ಯಾವುದೇ ರಕ್ತದ ಸಕ್ಕರೆ ಅಳತೆ ಉಳಿಸಲಾಗಿಲ್ಲ.',
    'Store prescriptions, lab slips, and X-ray reports safely in one place.': 'ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್‌ಗಳು, ಲ್ಯಾಬ್ ವರದಿಗಳು ಮತ್ತು ಎಕ್ಸ್-ರೇಗಳನ್ನು ಒಂದೇ ಸುರಕ್ಷಿತ ಸ್ಥಳದಲ್ಲಿಡಿ.',
    'Browse Directory': 'ಪಟ್ಟಿ ವೀಕ್ಷಿಸಿ',
    'View Govt. Schemes': 'ಸರ್ಕಾರಿ ಯೋಜನೆಗಳನ್ನು ನೋಡಿ',
    'Manage Visits': 'ಭೇಟಿಗಳನ್ನು ನಿರ್ವಹಿಸಿ',
    'Security & Privacy': 'ಭದ್ರತೆ ಮತ್ತು ಗೌಪ್ಯತೆ',
    'Add Reading': 'ಅಳತೆ ಸೇರಿಸಿ',
    'Save Reading': 'ಅಳತೆ ಉಳಿಸಿ',
    'PDF Summary': 'PDF ಸಾರಾಂಶ',
    'Add Goal': 'ಗುರಿ ಸೇರಿಸಿ',
    'Add goal': 'ಗುರಿ ಸೇರಿಸಿ',
    'Save Reminder': 'ಜ್ಞಾಪನೆ ಉಳಿಸಿ',
    'No health goals added yet.': 'ಇನ್ನೂ ಯಾವುದೇ ಆರೋಗ್ಯ ಗುರಿಗಳನ್ನು ಸೇರಿಸಲಾಗಿಲ್ಲ.',
    'No medication reminders saved. Never alter doses without consulting your doctor.': 'ಯಾವುದೇ ಔಷಧ ಜ್ಞಾಪನೆಗಳನ್ನು ಉಳಿಸಲಾಗಿಲ್ಲ. ವೈದ್ಯರ ಸಲಹೆಯಿಲ್ಲದೆ ಡೋಸ್ ಬದಲಾಯಿಸಬೇಡಿ.',
    'No appointments requested yet': 'ಇನ್ನೂ ಯಾವುದೇ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ವಿನಂತಿಸಲಾಗಿಲ್ಲ',
    'Save Appointment Request': 'ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ವಿನಂತಿ ಉಳಿಸಿ',
    'Upload Document': 'ದಾಖಲೆ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ',
    'Open / Preview': 'ತೆರೆಯಿರಿ / ಪೂರ್ವವೀಕ್ಷಣೆ',
    'Download (Decrypt)': 'ಡೌನ್‌ಲೋಡ್ (ಡಿಕ್ರಿಪ್ಟ್)',
    'Share Link': 'ಲಿಂಕ್ ಹಂಚಿಕೊಳ್ಳಿ',
    'Delete': 'ಅಳಿಸಿ',
    'Email Decrypted Copy (SMTP)': 'ಡಿಕ್ರಿಪ್ಟ್ ಮಾಡಿದ ಪ್ರತಿಯನ್ನು ಇಮೇಲ್ ಮಾಡಿ (SMTP)',
    'Send via SMTP': 'SMTP ಮೂಲಕ ಕಳುಹಿಸಿ',
    'Download & Compose Gmail': 'ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ Gmail ನಲ್ಲಿ ಕಳುಹಿಸಿ',
    'Run Real Chest X-Ray AI Analysis': 'ನೈಜ ಎದೆ ಎಕ್ಸ್-ರೇ AI ವಿಶ್ಲೇಷಣೆ ನಡೆಸಿ',
    'Run Real Wound Check': 'ನೈಜ ಗಾಯ ಪರಿಶೀಲನೆ ನಡೆಸಿ',
    'Open Portal': 'ಪೋರ್ಟಲ್ ತೆರೆಯಿರಿ',
    'Print / Save Card': 'ಕಾರ್ಡ್ ಪ್ರಿಂಟ್ / ಉಳಿಸಿ',
    'Save Health Passport': 'ಹೆಲ್ತ್ ಪಾಸ್‌ಪೋರ್ಟ್ ಉಳಿಸಿ',
    'Blood Group': 'ರಕ್ತದ ಗುಂಪು (Blood Group)',
    'Emergency Contact': 'ತುರ್ತು ಸಂಪರ್ಕ',
    'Known Allergies': 'ತಿಳಿದಿರುವ ಅಲರ್ಜಿಗಳು',
    'Health Goals & Medication Records': 'ಆರೋಗ್ಯ ಗುರಿಗಳು ಮತ್ತು ಔಷಧ ದಾಖಲೆಗಳು',
    'Goal Calendar & Interval Reminders': 'ಗುರಿ ಕ್ಯಾಲೆಂಡರ್ ಮತ್ತು ಮಧ್ಯಂತರ ಜ್ಞಾಪನೆಗಳು',
    'Save Scheduled Reminder': 'ನಿಗದಿತ ಜ್ಞಾಪನೆ ಉಳಿಸಿ',
    'Upcoming Scheduled Reminders': 'ಮುಂಬರುವ ನಿಗದಿತ ಜ್ಞಾಪನೆಗಳು',
    'All': 'ಎಲ್ಲಾ',
    'Submit': 'ಸಲ್ಲಿಸಿ',
    'Cancel': 'ರದ್ದುಮಾಡಿ',
    'Save': 'ಉಳಿಸಿ',
    'Loading…': 'ಲೋಡ್ ಆಗುತ್ತಿದೆ…',
    'Doctor Consultation': 'ವೈದ್ಯರ ಸಮಾಲೋಚನೆ',
    'Sign in with an AYUSETHU account to save health goals.': 'ಆರೋಗ್ಯ ಗುರಿಗಳನ್ನು ಉಳಿಸಲು ನಿಮ್ಮ ಆಯುಸೇತು ಖಾತೆಯಿಂದ ಸೈನ್ ಇನ್ ಮಾಡಿ.',
  },
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'SVG', 'TEXTAREA', 'KBD'])
const HAS_INDIC_RE = /[\u0900-\u097F\u0C80-\u0CFF]/
const HAS_LATIN_WORD_RE = /[A-Za-z]{2,}/

function loadStorageCache(lang: 'hi' | 'kn'): Record<string, string> {
  try {
    const raw = localStorage.getItem(`ayusethu.ui_tr.${lang}.v1`)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? { ...parsed, ...STATIC_UI_MAP[lang] } : { ...STATIC_UI_MAP[lang] }
  } catch {
    return { ...STATIC_UI_MAP[lang] }
  }
}

function saveStorageCache(lang: 'hi' | 'kn', map: Record<string, string>) {
  try {
    localStorage.setItem(`ayusethu.ui_tr.${lang}.v1`, JSON.stringify(map))
  } catch {
    /* quota ignored */
  }
}

function shouldSkipElement(el: Element | null): boolean {
  let cur: Element | null = el
  while (cur) {
    if (SKIP_TAGS.has(cur.tagName)) return true
    if (cur.hasAttribute('data-no-translate') || cur.classList.contains('cl-rootBox') || cur.classList.contains('font-mono')) {
      return true
    }
    if ((cur as HTMLElement).isContentEditable) return true
    cur = cur.parentElement
  }
  return false
}

function isTranslatableText(raw: string): boolean {
  const s = raw.trim()
  if (s.length < 2 || s.length > 360) return false
  if (!HAS_LATIN_WORD_RE.test(s) || HAS_INDIC_RE.test(s)) return false
  if (/^https?:\/\//i.test(s) || /^[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}$/.test(s)) return false
  if (/^[\d\s./:%+-]+$/.test(s)) return false
  if (s === 'AYUSETHU' || s === 'RAD-RELAY' || s === 'English' || s === 'EN' || s === 'PDF' || s === 'DICOM' || s === 'Clerk') return false
  return true
}

export function useGlobalPageTranslator() {
  const locale: Locale = useUiStore((s) => s.locale)
  const originalTextMap = React.useRef<WeakMap<Text, string>>(new WeakMap())
  const originalPlaceholderMap = React.useRef<WeakMap<Element, string>>(new WeakMap())
  const inflightRef = React.useRef<Set<string>>(new Set())

  React.useEffect(() => {
    const root = document.body
    if (!root) return

    const restoreEnglish = () => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      let node = walker.nextNode() as Text | null
      while (node) {
        const orig = originalTextMap.current.get(node)
        if (orig !== undefined && node.nodeValue !== orig) {
          node.nodeValue = orig
        }
        node = walker.nextNode() as Text | null
      }
      root.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((el) => {
        const origPh = originalPlaceholderMap.current.get(el)
        if (origPh !== undefined && el.getAttribute('placeholder') !== origPh) {
          el.setAttribute('placeholder', origPh)
        }
      })
    }

    if (locale === 'en') {
      restoreEnglish()
      return
    }

    const lang = locale
    let cancelled = false
    const dict = loadStorageCache(lang)

    const applyAndCollectMisses = (): string[] => {
      const misses: string[] = []
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      let node = walker.nextNode() as Text | null
      while (node) {
        if (!shouldSkipElement(node.parentElement)) {
          const val = node.nodeValue ?? ''
          let orig = originalTextMap.current.get(node)
          if (orig === undefined) {
            if (!isTranslatableText(val)) {
              node = walker.nextNode() as Text | null
              continue
            }
            orig = val
            originalTextMap.current.set(node, orig)
          }
          const key = orig.trim()
          const tr = dict[key]
          if (tr) {
            const lead = orig.match(/^\s*/)?.[0] ?? ''
            const trail = orig.match(/\s*$/)?.[0] ?? ''
            const formatted = `${lead}${tr}${trail}`
            if (node.nodeValue !== formatted) node.nodeValue = formatted
          } else if (isTranslatableText(key) && !inflightRef.current.has(`${lang}:${key}`)) {
            misses.push(key)
          }
        }
        node = walker.nextNode() as Text | null
      }

      root.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((el) => {
        if (shouldSkipElement(el)) return
        const val = el.getAttribute('placeholder') ?? ''
        let orig = originalPlaceholderMap.current.get(el)
        if (orig === undefined) {
          if (!isTranslatableText(val)) return
          orig = val
          originalPlaceholderMap.current.set(el, orig)
        }
        const tr = dict[orig.trim()]
        if (tr && el.getAttribute('placeholder') !== tr) {
          el.setAttribute('placeholder', tr)
        } else if (!tr && isTranslatableText(orig) && !inflightRef.current.has(`${lang}:${orig.trim()}`)) {
          misses.push(orig.trim())
        }
      })

      return Array.from(new Set(misses))
    }

    let timer: ReturnType<typeof setTimeout> | null = null
    const pass = async () => {
      if (cancelled) return
      const misses = applyAndCollectMisses()
      if (!misses.length || !isApiConfigured) return

      const batch = misses.slice(0, 60)
      batch.forEach((m) => inflightRef.current.add(`${lang}:${m}`))
      try {
        const res = await api.system.translate({ target_lang: lang, texts: batch })
        if (cancelled) return
        let updated = false
        for (const [k, v] of Object.entries(res.translations || {})) {
          if (v && v.trim()) {
            dict[k] = v.trim()
            updated = true
          }
        }
        if (updated) {
          saveStorageCache(lang, dict)
          applyAndCollectMisses()
        }
        if (misses.length > 60 && !cancelled) {
          schedulePass()
        }
      } catch {
        /* ignore offline or rate limit cleanly */
      } finally {
        batch.forEach((m) => inflightRef.current.delete(`${lang}:${m}`))
      }
    }

    const schedulePass = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        void pass()
      }, 180)
    }

    void pass()
    const obs = new MutationObserver(() => schedulePass())
    obs.observe(root, { childList: true, subtree: true })

    return () => {
      cancelled = true
      obs.disconnect()
      if (timer) clearTimeout(timer)
    }
  }, [locale])
}
