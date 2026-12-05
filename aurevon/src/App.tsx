import { useCallback, useEffect, useState } from 'react';
import { AurevonIntro } from './components/AurevonIntro';
import { LetterbloomStudio, type StudioTab } from './components/LetterbloomStudio';
import type { IntroDestination } from './components/Navbar';
import {
  type AppSection,
  getHashForSection,
  parseSectionFromHash,
  resolveInitialSection,
} from './state/navigation';
import { loadPrefs, savePrefs } from './storage/gardenDb';

export default function App() {
  const [prefs, setPrefs] = useState(() => loadPrefs());
  const [section, setSection] = useState<AppSection>(() =>
    resolveInitialSection(window.location.hash, loadPrefs().skipIntro)
  );
  const [openTutorialOnEnter, setOpenTutorialOnEnter] = useState(false);

  const navigateSection = useCallback((next: AppSection) => {
    setSection(next);
    const targetHash = getHashForSection(next);
    if (window.location.hash !== targetHash) {
      window.history.pushState(null, '', targetHash);
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseSectionFromHash(window.location.hash);
      if (parsed) setSection(parsed);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleEnterComplete = (dest: IntroDestination) => {
    savePrefs({ hasVisited: true });
    setPrefs((p) => ({ ...p, hasVisited: true }));
    if (dest === 'portrait') {
      setOpenTutorialOnEnter(false);
      navigateSection('portrait');
    } else if (dest === 'discover') {
      setOpenTutorialOnEnter(false);
      navigateSection('discover');
    } else if (dest === 'library') {
      setOpenTutorialOnEnter(false);
      navigateSection('library');
    } else if (dest === 'tutorial') {
      setOpenTutorialOnEnter(true);
      navigateSection('type');
    } else {
      setOpenTutorialOnEnter(false);
      navigateSection('type');
    }
  };

  if (section === 'intro') {
    return (
      <AurevonIntro
        hasVisitedBefore={prefs.hasVisited}
        onEnterComplete={handleEnterComplete}
      />
    );
  }

  const studioTab: StudioTab = section;

  return (
    <LetterbloomStudio
      activeTab={studioTab}
      onTabChange={(nextTab) => navigateSection(nextTab)}
      initialShowTutorial={openTutorialOnEnter}
      skipIntro={prefs.skipIntro}
      onToggleSkipIntro={(next) => {
        savePrefs({ skipIntro: next });
        setPrefs((p) => ({ ...p, skipIntro: next }));
      }}
      onReplayIntro={() => navigateSection('intro')}
    />
  );
}
