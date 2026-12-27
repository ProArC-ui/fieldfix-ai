export type AppLanguage = 'en' | 'hi' | 'mr' | 'ta' | 'te'

export interface LanguageOption {
  code: AppLanguage
  label: string
  nativeLabel: string
  speechLocale: string
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English', speechLocale: 'en-US' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', speechLocale: 'hi-IN' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी', speechLocale: 'mr-IN' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', speechLocale: 'ta-IN' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', speechLocale: 'te-IN' },
]

export function getSpeechLocale(lang: AppLanguage): string {
  return LANGUAGE_OPTIONS.find((l) => l.code === lang)?.speechLocale ?? 'en-US'
}

export interface TranslationStrings {
  newConsultation: string
  newChat: string
  home: string
  guidedDiagnostics: string
  photoDiagnosis: string
  faultCatalog: string
  recentChats: string
  identifyMachine: string
  identifySubtitle: string
  heroLead: string
  heroHighlight: string
  heroDesc: string
  machinePlaceholder: string
  cityPlaceholder: string
  symptomsPlaceholder: string
  chatPlaceholder: string
  scanPhoto: string
  voice: string
  stop: string
  phasesLabel: string
  feedback: string
  languageLabel: string
}

export const TRANSLATIONS: Record<AppLanguage, TranslationStrings> = {
  en: {
    newConsultation: 'New Repair Consultation',
    newChat: 'New Diagnosis Chat',
    home: 'Home',
    guidedDiagnostics: 'Guided Diagnostics',
    photoDiagnosis: 'Photo Diagnosis',
    faultCatalog: 'Fault Catalog',
    recentChats: 'Recent Chats',
    identifyMachine: 'Identify a machine',
    identifySubtitle: 'Use a photo or answer a few questions to get started.',
    heroLead: 'What machine are we',
    heroHighlight: 'fixing today?',
    heroDesc:
      'Describe symptoms, upload a photo of the equipment or fault, and optionally enter your city to find nearby repair shops.',
    machinePlaceholder: 'Machine type (e.g. Water Pump)',
    cityPlaceholder: 'City for local shops (optional)',
    symptomsPlaceholder: 'Describe symptoms, noises, leaks, or attach a machine photo...',
    chatPlaceholder: 'Type your answer or ask a follow-up question…',
    scanPhoto: 'Scan / Upload Photo',
    voice: 'Voice',
    stop: 'Stop',
    phasesLabel: 'Phases:',
    feedback: 'Feedback',
    languageLabel: 'Language',
  },
  hi: {
    newConsultation: 'नया मरम्मत परामर्श',
    newChat: 'नया निदान चैट',
    home: 'होम',
    guidedDiagnostics: 'गाइडेड डायग्नोस्टिक्स',
    photoDiagnosis: 'फ़ोटो निदान',
    faultCatalog: 'फ़ॉल्ट कैटलॉग',
    recentChats: 'हाल की चैट',
    identifyMachine: 'मशीन पहचानें',
    identifySubtitle: 'शुरू करने के लिए फ़ोटो अपलोड करें या कुछ सवालों के जवाब दें।',
    heroLead: 'आज हम किस मशीन की',
    heroHighlight: 'मरम्मत कर रहे हैं?',
    heroDesc:
      'लक्षण लिखें, मशीन या खराबी की फ़ोटो अपलोड करें, और नज़दीकी रिपेयर शॉप खोजने के लिए शहर दर्ज करें।',
    machinePlaceholder: 'मशीन का प्रकार (जैसे Water Pump)',
    cityPlaceholder: 'नज़दीकी दुकानों के लिए शहर (वैकल्पिक)',
    symptomsPlaceholder: 'लक्षण, आवाज़, लीकेज लिखें या मशीन की फ़ोटो लगाएं...',
    chatPlaceholder: 'अपना उत्तर लिखें या अगला सवाल पूछें…',
    scanPhoto: 'फ़ोटो अपलोड करें',
    voice: 'वॉइस',
    stop: 'रोकें',
    phasesLabel: 'चरण:',
    feedback: 'फ़ीडबैक',
    languageLabel: 'भाषा',
  },
  mr: {
    newConsultation: 'नवीन दुरुस्ती सल्ला',
    newChat: 'नवीन निदान चॅट',
    home: 'मुख्यपृष्ठ',
    guidedDiagnostics: 'मार्गदर्शित निदान',
    photoDiagnosis: 'फोटो निदान',
    faultCatalog: 'दोष कॅटलॉग',
    recentChats: 'अलीकडील चॅट्स',
    identifyMachine: 'मशीन ओळखा',
    identifySubtitle: 'सुरू करण्यासाठी फोटो अपलोड करा किंवा काही प्रश्नांची उत्तरे द्या.',
    heroLead: 'आज आपण कोणती मशीन',
    heroHighlight: 'दुरुस्त करत आहोत?',
    heroDesc:
      'लक्षणे लिहा, मशीन किंवा बिघाडाचा फोटो अपलोड करा आणि जवळचे दुरुस्ती केंद्र शोधण्यासाठी शहर टाका.',
    machinePlaceholder: 'मशीनचा प्रकार (उदा. Water Pump)',
    cityPlaceholder: 'जवळच्या दुकानांसाठी शहर (ऐच्छिक)',
    symptomsPlaceholder: 'लक्षणे, आवाज, गळती लिहा किंवा मशीनचा फोटो जोडा...',
    chatPlaceholder: 'तुमचे उत्तर लिहा किंवा पुढील प्रश्न विचारा…',
    scanPhoto: 'फोटो अपलोड करा',
    voice: 'आवाज',
    stop: 'थांबा',
    phasesLabel: 'टप्पे:',
    feedback: 'अभिप्राय',
    languageLabel: 'भाषा',
  },
  ta: {
    newConsultation: 'புதிய பழுதுபார்ப்பு ஆலோசனை',
    newChat: 'புதிய கண்டறிதல் உரையாடல்',
    home: 'முகப்பு',
    guidedDiagnostics: 'வழிகாட்டப்பட்ட கண்டறிதல்',
    photoDiagnosis: 'புகைப்பட கண்டறிதல்',
    faultCatalog: 'பழுது பட்டியல்',
    recentChats: 'சமீபத்திய உரையாடல்கள்',
    identifyMachine: 'இயந்திரத்தை அடையாளம் காண்க',
    identifySubtitle: 'தொடங்க புகைப்படத்தை பதிவேற்றவும் அல்லது சில கேள்விகளுக்கு பதிலளிக்கவும்.',
    heroLead: 'இன்று எந்த இயந்திரத்தை',
    heroHighlight: 'சரிசெய்கிறோம்?',
    heroDesc:
      'அறிகுறிகளை விவரிக்கவும், இயந்திரப் புகைப்படத்தை பதிவேற்றவும், அருகிலுள்ள பழுதுபார்ப்பு கடைகளைக் கண்டறிய நகரத்தை உள்ளிடவும்.',
    machinePlaceholder: 'இயந்திர வகை (எ.கா. Water Pump)',
    cityPlaceholder: 'அருகிலுள்ள கடைகளுக்கு நகரம் (விருப்பத்தேர்வு)',
    symptomsPlaceholder: 'அறிகுறிகள், சத்தம், கசிவு ஆகியவற்றை விவரிக்கவும் அல்லது புகைப்படம் இணைக்கவும்...',
    chatPlaceholder: 'உங்கள் பதிலை உள்ளிடவும் அல்லது தொடர் கேள்வி கேட்கவும்…',
    scanPhoto: 'புகைப்படம் பதிவேற்று',
    voice: 'குரல்',
    stop: 'நிறுத்து',
    phasesLabel: 'நிலைகள்:',
    feedback: 'கருத்து',
    languageLabel: 'மொழி',
  },
  te: {
    newConsultation: 'కొత్త మరమ్మత్తు సలహా',
    newChat: 'కొత్త డయాగ్నసిస్ చాట్',
    home: 'హోమ్',
    guidedDiagnostics: 'గైడెడ్ డయాగ్నస్టిక్స్',
    photoDiagnosis: 'ఫోటో నిర్ధారణ',
    faultCatalog: 'లోపాల జాబితా',
    recentChats: 'ఇటీవలి చాట్‌లు',
    identifyMachine: 'యంత్రాన్ని గుర్తించండి',
    identifySubtitle: 'ప్రారంభించడానికి ఫోటో అప్‌లోడ్ చేయండి లేదా కొన్ని ప్రశ్నలకు సమాధానం ఇవ్వండి.',
    heroLead: 'ఈరోజు మనం ఏ యంత్రాన్ని',
    heroHighlight: 'బాగు చేస్తున్నాము?',
    heroDesc:
      'లక్షణాలను వివరించండి, యంత్రం ఫోటో అప్‌లోడ్ చేయండి, సమీప మరమ్మత్తు షాపుల కోసం నగరాన్ని నమోదు చేయండి.',
    machinePlaceholder: 'యంత్రం రకం (ఉదా. Water Pump)',
    cityPlaceholder: 'సమీప షాపుల కోసం నగరం (ఐచ్ఛికం)',
    symptomsPlaceholder: 'లక్షణాలు, శబ్దాలు, లీక్‌లు వివరించండి లేదా ఫోటో జతచేయండి...',
    chatPlaceholder: 'మీ సమాధానం టైప్ చేయండి లేదా తదుపరి ప్రశ్న అడగండి…',
    scanPhoto: 'ఫోటో అప్‌లోడ్ చేయండి',
    voice: 'వాయిస్',
    stop: 'ఆపండి',
    phasesLabel: 'దశలు:',
    feedback: 'అభిప్రాయం',
    languageLabel: 'భాష',
  },
}
