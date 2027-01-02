import { describe, expect, it } from 'vitest';
import { COURSE_CATALOG, NEW_COURSES } from '../../maps/OfficialCourses';
import { findCourses, type CourseEntry } from '../courseFilter';

const courses: CourseEntry[] = COURSE_CATALOG.filter(c => c.order > 0).map(c => ({
  id: c.id, name: c.name, code: c.code, biome: c.biome,
  difficulty: c.difficulty, tierLabel: c.difficulty, recent: NEW_COURSES.includes(c),
}));

describe('shared stage search', () => {
  it('includes the entire campaign while keeping practice and imported maps separate', () => {
    expect(findCourses(courses, 'all', '')).toHaveLength(206);
    expect(findCourses(courses, 'new', '')).toHaveLength(NEW_COURSES.length);
    expect(findCourses(courses, 'all', '#２０６').map(c => c.code)).toEqual(['206']);
    expect(findCourses(courses, 'all', '2')[0].code).toBe('02');
    expect(findCourses(courses, 'all', '不落城 地狱')[0].code).toBe('206');
    expect(findCourses(courses, '简单', '206')).toHaveLength(0);
    expect(findCourses(courses, '地狱', '206')[0].code).toBe('206');
  });

  it('matches localized names, difficulty and biomes with a numeric prefix', () => {
    const es = { ...courses[0], name: 'Cañón', biome: 'Oasis', tierLabel: 'Fácil', code: '181' };
    expect(findCourses([es], 'all', '18 canon facil OASIS')).toEqual([es]);
    expect(findCourses([es], 'all', '182')).toHaveLength(0);
  });
});
