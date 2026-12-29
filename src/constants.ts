import type { BannerStyleOptions, MessageLanguage, PresetId } from './types';

export const DEFAULT_MESSAGE = `THANK YOU FOR YOUR ORDER!

Dear {{customer_name}},

Thank you for shopping with us. We truly appreciate your support. We hope you love your purchase!

With Love ❤️`;

export const DEFAULT_SECOND_LINE = 'Your positive review helps our small business grow!';

export const DEFAULT_OPTIONS: BannerStyleOptions = {
  language: 'en',
  presetId: 'thank-you',
  message: DEFAULT_MESSAGE,
  secondLine: DEFAULT_SECOND_LINE,
  picture: 'stars',
  border: 'solid',
  textAlign: 'center',
  printFormat: 'full-a4',
};

export const STORAGE_KEY = 'ecom_mitra_message_template';

export const OPTIONS_STORAGE_KEY = 'ecom_mitra_options_v2';

export const CUSTOMER_NAME_PLACEHOLDER = '{{customer_name}}';

export const FALLBACK_CUSTOMER_NAME = 'Valued Customer';

export const SAMPLE_PREVIEW_NAME = 'Vijendra Singh Bagwan';

export const OUTPUT_FILENAME_BASE = 'Ecom-Mitra-Thank-You-Labels';

/**
 * Generates a unique, filesystem-safe download filename with local timestamp
 * so saved PDFs never overwrite or overlap each other.
 * Example: Ecom-Mitra-Thank-You-Labels-2026-12-29_22-41-23.pdf
 */
export function buildTimestampedFilename(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${OUTPUT_FILENAME_BASE}-${yyyy}-${mm}-${dd}_${hh}-${min}-${ss}.pdf`;
}

export const MAX_MESSAGE_LENGTH = 280;
export const MAX_SECOND_LINE_LENGTH = 100;

export interface MessagePreset {
  id: Exclude<PresetId, 'custom'>;
  label: string;
  content: Record<MessageLanguage, { message: string; secondLine: string }>;
}

export const MESSAGE_PRESETS: MessagePreset[] = [
  {
    id: 'thank-you',
    label: 'Thank you note',
    content: {
      en: {
        message: DEFAULT_MESSAGE,
        secondLine: DEFAULT_SECOND_LINE,
      },
      hi: {
        message: `आपके ऑर्डर के लिए धन्यवाद!

प्रिय {{customer_name}},

हमारे साथ खरीदारी करने के लिए बहुत-बहुत धन्यवाद। हमें उम्मीद है कि आपको यह प्रोडक्ट ज़रूर पसंद आएगा!`,
        secondLine: 'आपका एक सकारात्मक रिव्यू हमारे छोटे व्यवसाय को आगे बढ़ाता है।',
      },
      'en-hi': {
        message: `THANK YOU FOR YOUR ORDER!

Dear {{customer_name}},

Thank you for shopping with us!
हमारे साथ खरीदारी करने के लिए धन्यवाद।`,
        secondLine: 'Please rate us 5 stars • कृपया हमें 5 स्टार रेटिंग दें',
      },
    },
  },
  {
    id: 'five-star',
    label: '5-star rating request',
    content: {
      en: {
        message: `Dear {{customer_name}},

Thank you for shopping with us! Please rate us 5 stars on Meesho.`,
        secondLine: 'Your positive review helps our small business grow!',
      },
      hi: {
        message: `प्रिय {{customer_name}},

हमारे साथ खरीदारी करने के लिए धन्यवाद! कृपया मीशो पर हमें 5 स्टार रेटिंग दें।`,
        secondLine: 'आपका प्यार और रिव्यू हमारे छोटे व्यवसाय को आगे बढ़ने में मदद करता है।',
      },
      'en-hi': {
        message: `Dear {{customer_name}},

Thank you for shopping with us! Please rate us 5 stars on Meesho.
कृपया मीशो पर हमें 5 स्टार रेटिंग दें।`,
        secondLine: 'Your positive review helps our small business grow!',
      },
    },
  },
  {
    id: 'made-with-love',
    label: 'Made with love',
    content: {
      en: {
        message: `Dear {{customer_name}},

This order was packed with love and care just for you. We hope it brings a big smile to your face!`,
        secondLine: 'With love — Thank you for supporting our small business!',
      },
      hi: {
        message: `प्रिय {{customer_name}},

यह ऑर्डर आपके लिए बहुत प्यार और सावधानी से पैक किया गया है। आशा है आपको यह बेहद पसंद आएगा!`,
        secondLine: 'सप्रेम धन्यवाद — हमारे छोटे व्यवसाय का साथ देने के लिए!',
      },
      'en-hi': {
        message: `Dear {{customer_name}},

Packed with love and care just for you!
यह ऑर्डर आपके लिए प्यार से पैक किया गया है।`,
        secondLine: 'Thank you for supporting our small business!',
      },
    },
  },
  {
    id: 'follow-shop',
    label: 'Follow our shop',
    content: {
      en: {
        message: `Dear {{customer_name}},

Thank you for your order! Follow our shop on Meesho to see new arrivals and special offers first.`,
        secondLine: 'Happy shopping — Visit us again soon!',
      },
      hi: {
        message: `प्रिय {{customer_name}},

आपके ऑर्डर के लिए धन्यवाद! नए प्रोडक्ट्स और खास ऑफ़र सबसे पहले देखने के लिए हमारी शॉप को फॉलो करें।`,
        secondLine: 'फिर से पधारिए — शुभ खरीदारी!',
      },
      'en-hi': {
        message: `Dear {{customer_name}},

Thank you for your order! Follow our shop on Meesho for new arrivals & offers.
नए प्रोडक्ट्स के लिए हमारी शॉप को फॉलो करें।`,
        secondLine: 'Visit us again soon!',
      },
    },
  },
  {
    id: 'happy-unboxing',
    label: 'Happy unboxing',
    content: {
      en: {
        message: `HAPPY UNBOXING!

Dear {{customer_name}},

Your special package has arrived! We hope you love your purchase as much as we loved packing it.`,
        secondLine: 'Share your happy photo in the review section!',
      },
      hi: {
        message: `हैप्पी अनबॉक्सिंग!

प्रिय {{customer_name}},

आपका खास पार्सल पहुँच चुका है! हमें उम्मीद है कि आपको अपना प्रोडक्ट बहुत पसंद आएगा।`,
        secondLine: 'रिव्यू में अपनी खुशियों भरी फोटो ज़रूर शेयर करें!',
      },
      'en-hi': {
        message: `HAPPY UNBOXING!

Dear {{customer_name}},

Hope you love your purchase!
आशा है आपको यह प्रोडक्ट ज़रूर पसंद आएगा!`,
        secondLine: 'Share your photo in the review section!',
      },
    },
  },
];
