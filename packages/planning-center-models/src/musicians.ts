/** Who plays or sings, told from the names churches give their positions and teams. */
import { resolvePositionIconId } from "@pcobooster/planning-center-models/position-icon";

const MUSIC_ICONS: ReadonlySet<string> = new Set([
  "guitar",
  "drum",
  "piano",
  "mic-vocal",
  "music",
]);

/** Instruments and roles without an icon of their own. */
const PLAYS =
  /\b(?:violins?|violas?|cell(?:o|os|ist)|fiddles?|strings|harps?|harmonicas?|accordions?|flutes?|clarinets?|oboes?|sax(?:ophones?)?|trumpets?|trombones?|tubas?|horns?|brass|woodwinds?|instrument(?:s|al|alists?)?|musicians?|music directors?|bgvs?|harmon(?:y|ies)|choirs?|(?:worship|song) (?:leaders?|pastors?)|(?:worship|praise) (?:team|band))\b/u;

/** Seats a band's team often holds that need no song learned. */
const DOES_NOT_PLAY =
  /\b(?:audio|sound|foh|tech(?:s|nicians?)?|lights?|lighting|hosts?|hospitality|setup|set up|stage|roadies?|prayer|ushers?|greeters?|pastors?|preachers?|speakers?|teachers?|helpers?|parents?|kids|childcare)\b/u;

/** "Choir parents" and "Music teacher" look after the musicians. */
const HELPS_THEM = /\b(?:teachers?|helpers?|parents?)\b/u;

/** "Lead" and "mic" alone tell nothing: an usher can lead, and a sound desk hands out mics. */
const SAYS_NOTHING = /\b(?:leads?|leaders?|mics?|microphones?)\b/gu;

/** Whether someone in this position has to know the songs. */
export const playsMusic = (positionName: string, teamName: string): boolean => {
  const position = positionName.toLowerCase();
  if (PLAYS.test(position)) {
    return !HELPS_THEM.test(position);
  }
  return (
    !DOES_NOT_PLAY.test(position) &&
    MUSIC_ICONS.has(
      resolvePositionIconId(
        position.replaceAll(SAYS_NOTHING, " "),
        teamName.toLowerCase().replaceAll(SAYS_NOTHING, " ")
      )
    )
  );
};
