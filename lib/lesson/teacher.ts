import { BLUE_CATFISH, type LessonProfile } from '@/lib/canvas/profile';

/*
 * The lesson's teacher, for the lines they say.
 */

// The lesson's teacher (its profile, lib/canvas/profile.ts): set by the Player for the lesson on the page
export let TEACHER: LessonProfile['teacher'] = BLUE_CATFISH.teacher;
export const setTeacher = (teacher: LessonProfile['teacher']) => { TEACHER = teacher; };
