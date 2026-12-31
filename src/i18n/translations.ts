import type { Language } from '../types/countdown';

export interface Translations {
  brand: {
    name: string;
    subtitleShort: string;
    subtitleFull: string;
  };
  header: {
    pillTapAudio: string;
    pillArmed: string;
    pillSynced: string;
    pillDropLive: string;
    soundOn: string;
    soundOff: string;
    infoLabel: string;
    switchLangAria: string;
  };
  countdown: {
    targetHeader: string;
    calmPrefix: string;
    calmIn: string;
    syncLiveCaption: string;
    hyperdriveCaption: string;
    finalSecondsLabel: string;
    hours: string;
    minutes: string;
    seconds: string;
    preview20sBadge: string;
    previewFullBadge: string;
    exitPreview: string;
  };
  dock: {
    dropMarkerLabel: string;
    armButton: string;
    armedStandbyTitle: string;
    armedStandbySub: string;
    syncedLiveTitle: string;
    dropLiveTitle: string;
    trackFinishedTitle: string;
    mutedTitle: string;
    preview20sBtn: string;
    exitPreviewBtn: string;
    syncDriftPrefix: string;
    watchFireworksPill: string;
    show2027Card: string;
  };
  celebration: {
    eyebrow: string;
    headline: string;
    subhead: string;
    dropTimeLabel: string;
    watchFireworks: string;
    replayDrop: string;
    shareLink: string;
    linkCopied: string;
    previewNotice: string;
    backToLive: string;
  };
  info: {
    title: string;
    subtitle: string;
    timelineHeading: string;
    step1Time: string;
    step1Title: string;
    step1Desc: string;
    step2Time: string;
    step2Title: string;
    step2Desc: string;
    step3Time: string;
    step3Title: string;
    step3Desc: string;
    clockHeading: string;
    clockOffsetLabel: string;
    clockTargetLabel: string;
    testFullBtn: string;
    test20sBtn: string;
    close: string;
  };
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    brand: {
      name: 'MYANMAR 2027',
      subtitleShort: '5:15 BEAT DROP · MMT',
      subtitleFull: '5:15 BEAT-DROP SYNC · MMT',
    },
    header: {
      pillTapAudio: 'TAP AUDIO',
      pillArmed: 'ARMED',
      pillSynced: 'SYNCED',
      pillDropLive: 'DROP LIVE',
      soundOn: 'Sound On',
      soundOff: 'Sound Muted',
      infoLabel: 'Sync Info',
      switchLangAria: 'Switch language to Burmese',
    },
    countdown: {
      targetHeader: 'JAN 1, 2027 · 12:00 AM MMT',
      calmPrefix: 'LOOPING IN SYNC · FINAL 5:15 RUN AT 23:54:45 MMT',
      calmIn: 'IN',
      syncLiveCaption: 'FINAL 5:15 RUN LIVE · BEAT DROP AT 00:00:00',
      hyperdriveCaption: 'FINAL MINUTE · BRACE FOR THE 5:15 DROP',
      finalSecondsLabel: '5:15 DROP IMMINENT',
      hours: 'HRS',
      minutes: 'MIN',
      seconds: 'SEC',
      preview20sBadge: '20s BEAT-DROP PREVIEW',
      previewFullBadge: 'FULL 5:15 BUILDUP PREVIEW',
      exitPreview: 'Back to Live',
    },
    dock: {
      dropMarkerLabel: '5:15 DROP',
      armButton: 'Start Synced Loop',
      armedStandbyTitle: 'Phase-Locked Live',
      armedStandbySub: 'Final run 23:54:45 MMT',
      syncedLiveTitle: 'Phase-Locked Live',
      dropLiveTitle: '5:15 Beat Drop Live!',
      trackFinishedTitle: 'Phase-Locked Live',
      mutedTitle: 'Audio Muted · Tap',
      preview20sBtn: 'Preview (20s)',
      exitPreviewBtn: 'Exit Preview',
      syncDriftPrefix: 'Sync',
      watchFireworksPill: 'Full-Screen Fireworks Active',
      show2027Card: '2027 Card',
    },
    celebration: {
      eyebrow: 'JAN 1, 2027 · 00:00:00 MMT · 5:15 BEAT DROP',
      headline: 'HAPPY NEW YEAR MYANMAR',
      subhead: 'Welcome to 2027 — synced live on Myanmar Standard Time.',
      dropTimeLabel: '5:15 BEAT DROP HIT AT 00:00:00 MMT',
      watchFireworks: 'Watch Full-Screen Fireworks',
      replayDrop: 'Replay 5:15 Drop',
      shareLink: 'Share Link',
      linkCopied: 'Link Copied!',
      previewNotice: 'Local beat-drop rehearsal — live Jan 1 midnight countdown untouched.',
      backToLive: 'Back to Live Midnight Countdown',
    },
    info: {
      title: '5:15 Beat-Drop Sync Engine',
      subtitle: 'Server-synced Myanmar midnight audio & 3D fireworks choreography.',
      timelineHeading: 'Exact Midnight Schedule (MMT · UTC+6:30)',
      step1Time: 'NOW → 23:54:45 MMT',
      step1Title: 'Continuous Phase-Locked 8:20 Loop',
      step1Desc:
        'The song loops seamlessly right now at the exact modular offset so every 8:20 wrap aligns dead-on to 0:00 at 23:54:45 MMT.',
      step2Time: '00:00:00 MMT',
      step2Title: 'Exact 5:15 Beat Drop + 2027 Fireworks',
      step2Desc:
        'Precision pre-drop lock at T-10s ensures zero seek stutter so the 5:15 drop explodes at exact midnight.',
      step3Time: '00:03:05 MMT',
      step3Title: 'Continuous Finale (5:15 → 8:20)',
      step3Desc:
        'Audio-reactive 3D cryo-crimson fireworks keep bursting to live bass hits through the end of the track.',
      clockHeading: 'Live Server Clock Status',
      clockOffsetLabel: 'Clock Offset',
      clockTargetLabel: 'Target Midnight',
      testFullBtn: 'Test Full 5:15 Buildup (From 0:00)',
      test20sBtn: 'Preview Final 20s Drop (From 4:55)',
      close: 'Close',
    },
  },
  my: {
    brand: {
      name: 'MYANMAR 2027',
      subtitleShort: '5:15 BEAT DROP · MMT',
      subtitleFull: '5:15 BEAT-DROP ညသန်းခေါင် · MMT',
    },
    header: {
      pillTapAudio: 'အသံဖွင့်ပါ',
      pillArmed: 'အသင့်ဖြစ်',
      pillSynced: 'ချိတ်ဆက်ပြီး',
      pillDropLive: 'DROP စပြီ',
      soundOn: 'အသံဖွင့်ထားသည်',
      soundOff: 'အသံပိတ်ထားသည်',
      infoLabel: 'အချိန်ချိတ်ဆက်မှု',
      switchLangAria: 'Switch language to English',
    },
    countdown: {
      targetHeader: 'ဇန်နဝါရီ ၁၊ ၂၀၂၇ · ည ၁၂:၀၀ MMT',
      calmPrefix: 'သီချင်း ၂၃:၅၄:၄၅ နှင့်ချိန်ကိုက်ဖွင့်နေသည်',
      calmIn: 'ကျန်ချိန်',
      syncLiveCaption: 'နောက်ဆုံး 5:15 စတင်ပြီး · ည ၁၂:၀၀ တွင် DROP ကျမည်',
      hyperdriveCaption: 'နောက်ဆုံး ၁ မိနစ် · 5:15 BEAT DROP အတွက် အသင့်ပြင်ပါ',
      finalSecondsLabel: '5:15 DROP ကျတော့မည်',
      hours: 'နာရီ',
      minutes: 'မိနစ်',
      seconds: 'စက္ကန့်',
      preview20sBadge: '၂၀ စက္ကန့် BEAT-DROP အစမ်းကြည့်',
      previewFullBadge: '၅:၁၅ သီချင်းအစမှ အစမ်းကြည့်',
      exitPreview: 'တိုက်ရိုက်သို့',
    },
    dock: {
      dropMarkerLabel: '5:15 DROP',
      armButton: '5:15 သီချင်းဖွင့်ရန်',
      armedStandbyTitle: '5:15 Sync ချိတ်ပြီး',
      armedStandbySub: '၂၃:၅၄:၄၅ MMT နောက်ဆုံးအပတ်',
      syncedLiveTitle: '5:15 Sync ချိတ်ပြီး',
      dropLiveTitle: '5:15 Beat Drop ကျပြီ!',
      trackFinishedTitle: '5:15 Sync ချိတ်ပြီး',
      mutedTitle: 'အသံပိတ်ထားသည်',
      preview20sBtn: 'အစမ်း (20s)',
      exitPreviewBtn: 'အစမ်းပိတ်မည်',
      syncDriftPrefix: 'ချိန်ညှိ',
      watchFireworksPill: 'မီးရှူးမီးပန်း မျက်နှာပြင်အပြည့်',
      show2027Card: '၂၀၂၇ ကတ်',
    },
    celebration: {
      eyebrow: 'ဇန်နဝါရီ ၁၊ ၂၀၂၇ · ၀၀:၀၀:၀၀ MMT · 5:15 BEAT DROP',
      headline: 'နှစ်သစ်မင်္ဂလာ ၂၀၂၇',
      subhead: 'မြန်မာစံတော်ချိန် ည ၁၂:၀၀ တိတိ 5:15 Beat Drop နှင့်အတူ နှစ်သစ်ကို ကြိုဆိုပါသည်။',
      dropTimeLabel: '၀၀:၀၀:၀၀ MMT တွင် 5:15 BEAT DROP တိကျစွာ ကျရောက်ပြီး',
      watchFireworks: 'မီးရှူးမီးပန်း မျက်နှာပြင်အပြည့်ကြည့်ရန်',
      replayDrop: '5:15 ပြန်ကြည့်မည်',
      shareLink: 'လင့်ခ်မျှဝေမည်',
      linkCopied: 'လင့်ခ်ကူးယူပြီး!',
      previewNotice: 'အစမ်းကြည့်ရှုမှုသာ — ဇန်နဝါရီ ၁ တကယ့်ညသန်းခေါင်အချိန်ကို မထိခိုက်ပါ။',
      backToLive: 'တိုက်ရိုက်ညသန်းခေါင် အချိန်သို့ ပြန်သွားရန်',
    },
    info: {
      title: '5:15 Beat-Drop အချိန်ချိတ်ဆက်စနစ်',
      subtitle: 'မြန်မာစံတော်ချိန် ညသန်းခေါင်တိတိ သီချင်းနှင့် 3D မီးရှူးမီးပန်း ချိတ်ဆက်မှု။',
      timelineHeading: 'ညသန်းခေါင် အချိန်ဇယား (MMT · UTC+6:30)',
      step1Time: 'ယခု → ၂၃:၅၄:၄၅ MMT',
      step1Title: '8:20 သီချင်း တိုက်ရိုက်ချိန်ကိုက်ဖွင့်ခြင်း',
      step1Desc:
        'သီချင်းကို ယခုမှစ၍ ညသန်းခေါင်နှင့် ချိန်ကိုက်ဖွင့်ထားပြီး ၂၃:၅၄:၄၅ MMT တွင် 0:00 တိတိ စတင်ကာ ည ၁၂:၀၀ တွင် 5:15 Drop တိုက်ရိုက်ကျပါမည်။',
      step2Time: '၀၀:၀၀:၀၀ MMT',
      step2Title: '5:15 Beat Drop နှင့် ၂၀၂၇ မီးရှူးမီးပန်း',
      step2Desc:
        'နောက်ဆုံး ၁၀ စက္ကန့်မတိုင်မီ တိကျစွာ ချိန်ညှိပေးထား၍ ည ၁၂:၀၀ တိတိတွင် 5:15 Beat Drop ပေါက်ကွဲပါမည်။',
      step3Time: '၀၀:၀၃:၀၅ MMT',
      step3Title: 'နှစ်သစ်မီးရှူးမီးပန်းပွဲ (5:15 → 8:20)',
      step3Desc:
        'သီချင်း Bass စည်းချက်အတိုင်း 3D မီးရှူးမီးပန်းများ သီချင်းပြီးဆုံးသည်အထိ ဆက်လက်ပေါက်ကွဲနေပါမည်။',
      clockHeading: 'ဆာဗာအချိန် အခြေအနေ',
      clockOffsetLabel: 'အချိန်ကွာဟချက်',
      clockTargetLabel: 'ညသန်းခေါင်ပစ်မှတ်',
      testFullBtn: '5:15 သီချင်းအစမှ အစမ်းကြည့်ရန် (0:00)',
      test20sBtn: 'နောက်ဆုံး ၂၀ စက္ကန့် Drop အစမ်းကြည့်ရန် (4:55)',
      close: 'ပိတ်ရန်',
    },
  },
};
