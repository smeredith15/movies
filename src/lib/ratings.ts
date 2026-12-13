import { mergeById, readJson, writeJson } from './github';
import type { FilmRating } from './rating';
import type { Person } from './types';

/**
 * Ratings are one file per person.
 *
 * They are a private judgement the way a ballot is, and the percentiles that
 * drive the plot and the overall score are a ranking against *your own*
 * library — mixing two people's scores into one shelf would rank each of you
 * against the other's taste.
 */
export const ratingsPath = (person: Person) => `data/ratings/${person}.json`;

export const loadRatings = (person: Person) =>
  readJson<FilmRating[]>(ratingsPath(person), []).then((f) => f.data);

export const saveRating = (person: Person, rating: FilmRating, message: string) =>
  writeJson<FilmRating[]>(ratingsPath(person), [], (current) => mergeById(current, [rating]), message);

export const deleteRating = (person: Person, id: string, message: string) =>
  writeJson<FilmRating[]>(ratingsPath(person), [], (current) => mergeById(current, [], [id]), message);
