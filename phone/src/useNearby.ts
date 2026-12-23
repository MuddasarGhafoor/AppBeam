import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import nearby from '../modules/appbeam-nearby';
import type { Project } from './projects';

/** Projects running on laptops on the same Wi-Fi, updated as they start and stop. */
export function useNearby(): Project[] {
  const [projects, setProjects] = useState<Project[]>([]);

  useEffect(() => {
    if (!nearby) return;
    const finder = nearby;
    const change = finder.addListener('onChange', (event) => {
      const byUrl = new Map(event.projects.map((p) => [p.url, { url: p.url, name: p.name || p.url, laptop: p.laptop }]));
      setProjects([...byUrl.values()]);
    });
    // Searching keeps the Wi-Fi awake, so it only runs while the screen is in use.
    const follow = (state: string | null | undefined) => {
      if (state === 'active') {
        finder.start();
      } else if (state === 'background') {
        finder.stop();
        setProjects([]);
      }
    };
    follow(AppState.currentState);
    const app = AppState.addEventListener('change', follow);
    return () => {
      app.remove();
      change.remove();
      finder.stop();
    };
  }, []);

  return projects;
}
