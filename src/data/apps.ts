export type DetoxApp = {
  id: string;
  name: string;
  category: string;
  accent: string;
  /** Deep link / URL scheme used to open the app */
  launchUrl: string;
  androidPackage?: string;
  iosBundleId?: string;
};

export const DETOX_APPS: DetoxApp[] = [
  {
    id: 'instagram',
    name: 'Instagram',
    category: 'Social',
    accent: '#E1306C',
    launchUrl: 'instagram://app',
    androidPackage: 'com.instagram.android',
    iosBundleId: 'com.burbn.instagram',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    category: 'Social',
    accent: '#FFFFFF',
    launchUrl: 'snssdk1233://',
    androidPackage: 'com.zhiliaoapp.musically',
    iosBundleId: 'com.zhiliaoapp.musically',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    category: 'Video',
    accent: '#FF0000',
    launchUrl: 'youtube://',
    androidPackage: 'com.google.android.youtube',
    iosBundleId: 'com.google.ios.youtube',
  },
  {
    id: 'x',
    name: 'X',
    category: 'Social',
    accent: '#FFFFFF',
    launchUrl: 'twitter://',
    androidPackage: 'com.twitter.android',
    iosBundleId: 'com.atebits.Tweetie2',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    category: 'Social',
    accent: '#1877F2',
    launchUrl: 'fb://',
    androidPackage: 'com.facebook.katana',
    iosBundleId: 'com.facebook.Facebook',
  },
  {
    id: 'reddit',
    name: 'Reddit',
    category: 'Social',
    accent: '#FF4500',
    launchUrl: 'reddit://',
    androidPackage: 'com.reddit.frontpage',
    iosBundleId: 'com.reddit.Reddit',
  },
  {
    id: 'snapchat',
    name: 'Snapchat',
    category: 'Social',
    accent: '#FFFC00',
    launchUrl: 'snapchat://',
    androidPackage: 'com.snapchat.android',
    iosBundleId: 'com.toyopagroup.picaboo',
  },
  {
    id: 'discord',
    name: 'Discord',
    category: 'Social',
    accent: '#5865F2',
    launchUrl: 'discord://',
    androidPackage: 'com.discord',
    iosBundleId: 'com.hammerandchisel.discord',
  },
  {
    id: 'pinterest',
    name: 'Pinterest',
    category: 'Social',
    accent: '#E60023',
    launchUrl: 'pinterest://',
    androidPackage: 'com.pinterest',
    iosBundleId: 'pinterest',
  },
  {
    id: 'threads',
    name: 'Threads',
    category: 'Social',
    accent: '#FFFFFF',
    launchUrl: 'barcelona://',
    androidPackage: 'com.instagram.barcelona',
    iosBundleId: 'com.burbn.barcelona',
  },
];

export function getAppById(id: string): DetoxApp | undefined {
  return DETOX_APPS.find((app) => app.id === id);
}
