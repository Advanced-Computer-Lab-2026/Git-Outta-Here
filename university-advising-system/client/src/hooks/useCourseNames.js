import { useEffect, useState } from 'react';
import { courseService } from '../services/courseService';

/**
 * Course code -> course name, from the course catalogue (GET /courses, open to every signed-in role).
 * Every schedule layout shows the course name under the code, like the schedule card on the student
 * details page. Some schedule data carries the name on each slot; this lookup fills it in where it does not.
 * The catalogue is loaded once per session and shared by every grid on the page.
 */
export const normalizeCourseCode = (code) => String(code || '').replace(/\s+/g, '').toUpperCase();

let cache = null;
let pending = null;

function loadCourseNames() {
  if (cache) return Promise.resolve(cache);
  if (!pending) {
    pending = courseService
      .getAll({ includeInactive: true })
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        const map = new Map();
        list.forEach((course) => {
          if (course?.courseCode && course?.courseName) map.set(normalizeCourseCode(course.courseCode), course.courseName);
        });
        cache = map;
        return map;
      })
      .catch(() => {
        pending = null; // try again next time; the grid still shows codes meanwhile
        return new Map();
      });
  }
  return pending;
}

/** Returns the shared Map (empty until loaded). Pass enabled=false to skip loading when names are already known. */
export default function useCourseNames(enabled = true) {
  const [names, setNames] = useState(() => cache || new Map());
  useEffect(() => {
    if (!enabled || cache) {
      if (cache && names !== cache) setNames(cache);
      return undefined;
    }
    let active = true;
    loadCourseNames().then((map) => { if (active) setNames(map); });
    return () => { active = false; };
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return names;
}
