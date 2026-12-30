import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type AppLang = 'en' | 'bn';

const LANG_STORAGE_KEY = 'boooqd.lang.v1';

const DICTIONARY = {
  en: {
    // Header & Menu
    'nav.search': 'Search models',
    'nav.pricing': 'Pricing',
    'nav.settings': 'Settings',
    'nav.signIn': 'Sign in',
    'nav.signOut': 'Sign out',
    'nav.wallet': 'Wallet',
    'nav.language': 'Language',
    // Footer
    'footer.tagline': 'Pay-per-generation AI video and image studio in taka.',
    // Home
    'home.openVideo': 'Open video',
    'home.createImage': 'Create image',
    'home.featuredLooks': 'Featured looks',
    'home.starterLooks': 'Starter looks',
    'home.openStudio': 'Open studio →',
    'home.showcase': 'Showcase',
    // Auth
    'auth.welcome': 'Welcome to boooqd',
    'auth.createAccount': 'Create account',
    'auth.signIn': 'Sign in',
    'auth.resetPassword': 'Reset password',
    'auth.setNewPassword': 'Set new password',
    'auth.emailLink': 'Email me a link',
    'auth.forgotPassword': 'Forgot password?',
    'auth.oneTimeLink': 'Email me a one-time link',
    'auth.returnToSignIn': 'Return to sign in',
    'auth.back': 'Back',
    'auth.google': 'Continue with Google',
    'auth.googleConnecting': 'Connecting to Google…',
    'auth.emailLabel': 'Email address',
    'auth.passwordLabel': 'Password',
    'auth.newPasswordLabel': 'New password',
    'auth.confirmPasswordLabel': 'Confirm password',
    'auth.saveNewPassword': 'Save new password',
    'auth.savingPassword': 'Saving password…',
    'auth.trustCue': 'No monthly subscription · Top up with bKash, Nagad, or Rocket',
    // Library
    'library.assets': 'Assets',
    'library.searchPlaceholder': 'Search prompts or models…',
    'library.statusAll': 'All',
    'library.statusDone': 'Done',
    'library.statusProcessing': 'Processing',
    'library.statusFailed': 'Failed',
    'library.sortNewest': 'Newest',
    'library.sortOldest': 'Oldest',
    'library.clearFilters': 'Clear filters',
    'library.noMatches': 'No assets match your current filters.',
    'library.createImage': 'Create image',
    'library.createVideo': 'Create video',
    // Studio
    'studio.recentPrompts': 'Recent prompts',
    'studio.recentEmptyTitle': 'No recent prompts yet',
    'studio.recentEmptyDesc': 'Prompts you generate in this studio will appear here for quick reuse.',
    'studio.clearHistory': 'Clear',
    'studio.afterBalance': 'After',
    'studio.shortBy': 'Short by',
    'studio.draftSaved': 'Draft saved',
    'studio.estimated': 'Estimated',
  },
  bn: {
    // Header & Menu
    'nav.search': 'মডেল খুঁজুন',
    'nav.pricing': 'প্রাইসিং',
    'nav.settings': 'সেটিংস',
    'nav.signIn': 'সাইন ইন',
    'nav.signOut': 'সাইন আউট',
    'nav.wallet': 'ওয়ালেট',
    'nav.language': 'ভাষা',
    // Footer
    'footer.tagline': 'টাকায় পে-পার-জেনারেশন এআই ভিডিও ও ইমেজ স্টুডিও।',
    // Home
    'home.openVideo': 'ভিডিও খুলুন',
    'home.createImage': 'ইমেজ বানান',
    'home.featuredLooks': 'ফিচার্ড লুকস',
    'home.starterLooks': 'স্টার্টার লুকস',
    'home.openStudio': 'স্টুডিও খুলুন →',
    'home.showcase': 'শোকেস',
    // Auth
    'auth.welcome': 'boooqd-এ স্বাগতম',
    'auth.createAccount': 'অ্যাকাউন্ট খুলুন',
    'auth.signIn': 'সাইন ইন',
    'auth.resetPassword': 'পাসওয়ার্ড রিসেট',
    'auth.setNewPassword': 'নতুন পাসওয়ার্ড সেট করুন',
    'auth.emailLink': 'ইমেইলে লিংক পাঠান',
    'auth.forgotPassword': 'পাসওয়ার্ড ভুলে গেছেন?',
    'auth.oneTimeLink': 'ওয়ান-টাইম লিংক ইমেইল করুন',
    'auth.returnToSignIn': 'সাইন ইনে ফিরে যান',
    'auth.back': 'পিছনে',
    'auth.google': 'Google দিয়ে চালিয়ে যান',
    'auth.googleConnecting': 'Google-এ সংযোগ হচ্ছে…',
    'auth.emailLabel': 'ইমেইল ঠিকানা',
    'auth.passwordLabel': 'পাসওয়ার্ড',
    'auth.newPasswordLabel': 'নতুন পাসওয়ার্ড',
    'auth.confirmPasswordLabel': 'পাসওয়ার্ড নিশ্চিত করুন',
    'auth.saveNewPassword': 'নতুন পাসওয়ার্ড সেভ করুন',
    'auth.savingPassword': 'সেভ হচ্ছে…',
    'auth.trustCue': 'মাসিক সাবস্ক্রিপশন নেই · bKash, Nagad বা Rocket-এ টপ-আপ করুন',
    // Library
    'library.assets': 'অ্যাসেটস',
    'library.searchPlaceholder': 'প্রম্পট বা মডেল খুঁজুন…',
    'library.statusAll': 'সব',
    'library.statusDone': 'সম্পন্ন',
    'library.statusProcessing': 'চলমান',
    'library.statusFailed': 'ব্যর্থ',
    'library.sortNewest': 'নতুন আগে',
    'library.sortOldest': 'পুরোনো আগে',
    'library.clearFilters': 'ফিল্টার মুছুন',
    'library.noMatches': 'এই ফিল্টারে কোনো অ্যাসেট পাওয়া যায়নি।',
    'library.createImage': 'ইমেজ বানান',
    'library.createVideo': 'ভিডিও বানান',
    // Studio
    'studio.recentPrompts': 'সাম্প্রতিক প্রম্পট',
    'studio.recentEmptyTitle': 'এখনো কোনো প্রম্পট নেই',
    'studio.recentEmptyDesc': 'আপনার তৈরি করা প্রম্পটগুলো দ্রুত আবার ব্যবহার করতে এখানে দেখাবে।',
    'studio.clearHistory': 'মুছুন',
    'studio.afterBalance': 'বাকি থাকবে',
    'studio.shortBy': 'কম আছে',
    'studio.draftSaved': 'ড্রাফট সেভ হয়েছে',
    'studio.estimated': 'আনুমানিক খরচ',
  },
} as const;

export type TranslationKey = keyof typeof DICTIONARY.en;

interface I18nContextValue {
  lang: AppLang;
  setLang: (next: AppLang) => void;
  toggleLang: () => void;
  t: (key: TranslationKey) => string;
}

function readInitialLang(): AppLang {
  try {
    const raw = window.localStorage.getItem(LANG_STORAGE_KEY);
    return raw === 'bn' ? 'bn' : 'en';
  } catch {
    return 'en';
  }
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  t: (key) => DICTIONARY.en[key],
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLang>(() => readInitialLang());

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  const setLang = useCallback((next: AppLang) => {
    setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'en' ? 'bn' : 'en'));
  }, []);

  const t = useCallback(
    (key: TranslationKey): string => DICTIONARY[lang][key] || DICTIONARY.en[key],
    [lang],
  );

  const value = useMemo(
    () => ({ lang, setLang, toggleLang, t }),
    [lang, setLang, toggleLang, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
