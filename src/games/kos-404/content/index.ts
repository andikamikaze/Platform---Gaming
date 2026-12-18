import type { LevelDef } from "../engine/types";
import { wrongNumber } from "./chapter-1/01-wrong-number";
import { unsentMessage } from "./chapter-1/02-unsent-message";
import { lastPhoto } from "./chapter-1/03-the-last-photo";
import { missedCall } from "./chapter-1/04-missed-call";
import { threeThirtyThree } from "./chapter-1/05-333-am";
import { mothersContact } from "./chapter-1/06-mothers-contact";
import { sevenSeconds } from "./chapter-1/07-seven-seconds";
import { delivered } from "./chapter-1/08-delivered";
import { shoppingList } from "./chapter-1/09-shopping-list";
import { unknownWifi } from "./chapter-1/10-unknown-wifi";
import { lastGroupMessage } from "./chapter-1/11-last-group-message";
import { tomorrowsAppointment } from "./chapter-1/12-tomorrows-appointment";
import { wallpaper } from "./chapter-1/13-wallpaper";
import { hiddenAlbum } from "./chapter-1/14-hidden-album";
import { lastRide } from "./chapter-1/15-last-ride";
import { doorstep } from "./chapter-1/16-doorstep";
import { openTabs } from "./chapter-1/17-open-tabs";
import { duplicateFace } from "./chapter-1/18-duplicate-face";
import { lastOnline } from "./chapter-1/19-last-online";
import { room404 } from "./chapter-1/20-room-404";
import { group404 } from "./chapter-2/21-group-404";
import { archived } from "./chapter-2/22-archived";
import { sharedMemories } from "./chapter-2/23-shared-memories";
import { renamedContact } from "./chapter-2/24-renamed-contact";
import { callRecording } from "./chapter-2/25-call-recording";
import { searchHistory } from "./chapter-2/26-search-history";
import { roomRent } from "./chapter-2/27-room-rent";
import { smartLock } from "./chapter-2/28-smart-lock";
import { movingLocation } from "./chapter-2/29-moving-location";
import { cctvBackup } from "./chapter-2/30-cctv-backup";
import { lostCat } from "./chapter-2/31-lost-cat";
import { theInvitation } from "./chapter-2/32-the-invitation";
import { theLandlord } from "./chapter-2/33-the-landlord";
import { foreignLanguage } from "./chapter-2/34-foreign-language";
import { brokenConversation } from "./chapter-2/35-broken-conversation";
import { twoDevices } from "./chapter-2/36-two-devices-one-account";
import { recentlyDeleted } from "./chapter-2/37-recently-deleted";
import { panorama } from "./chapter-2/38-panorama";
import { scheduledPost } from "./chapter-2/39-scheduled-post";
import { doNotReply } from "./chapter-2/40-do-not-reply";
import { screenTime } from "./chapter-3/41-screen-time";
import { notificationGhost } from "./chapter-3/42-notification-ghost";
import { screenshotInside } from "./chapter-3/43-screenshot-inside";
import { mirrorText } from "./chapter-3/44-mirror-text";
import { frequency } from "./chapter-3/45-frequency";
import { differentTimezone } from "./chapter-3/46-different-timezone";
import { notesHistory } from "./chapter-3/47-notes-history";
import { wrongTimestamp } from "./chapter-3/48-wrong-timestamp";
import { unknownFile } from "./chapter-3/49-unknown-file";
import { someoneTookAPicture } from "./chapter-3/50-someone-took-a-picture";
import { suggestedWords } from "./chapter-3/51-suggested-words";
import { focusMode } from "./chapter-3/52-focus-mode";
import { nearbyDevice } from "./chapter-3/53-nearby-device";
import { hiddenNetwork } from "./chapter-3/54-hidden-network";
import { fileNames } from "./chapter-3/55-file-names";
import { uninstalled } from "./chapter-3/56-uninstalled";
import { autoReply } from "./chapter-3/57-auto-reply";
import { permissionDenied } from "./chapter-3/58-permission-denied";
import { callWithoutContact } from "./chapter-3/59-call-without-contact";
import { offlineMessage } from "./chapter-3/60-offline-message";
import { parallelPhone } from "./chapter-4/61-parallel-phone";
import { contactWeb } from "./chapter-4/62-contact-web";
import { typing } from "./chapter-4/63-typing";
import { dontHangUp } from "./chapter-4/64-dont-hang-up";
import { messageAtMidnight } from "./chapter-4/65-message-at-midnight";
import { residentsOnly } from "./chapter-4/66-residents-only";
import { livePhoto } from "./chapter-4/67-live-photo";
import { wrongFloor } from "./chapter-4/68-wrong-floor";
import { batteryAtOne } from "./chapter-4/69-battery-at-one";
import { emergencyContacts } from "./chapter-4/70-emergency-contacts";
import { threeConversations } from "./chapter-4/71-three-conversations";
import { twoTruths } from "./chapter-4/72-two-truths";
import { keyboardSwitch } from "./chapter-4/73-keyboard-switch";
import { untrustedReply } from "./chapter-4/74-untrusted-reply";
import { myOwnNumber } from "./chapter-4/75-my-own-number";
import { backdated } from "./chapter-4/76-backdated";
import { elevatorVoice } from "./chapter-4/77-elevator-voice";
import { missingPoll } from "./chapter-4/78-missing-poll";
import { frontCamera } from "./chapter-4/79-front-camera";
import { stillOnline } from "./chapter-4/80-still-online";
import { sevenFoundPhones } from "./chapter-5/81-seven-found-phones";
import { connectionMap } from "./chapter-5/82-connection-map";
import { fragmentsOfVoice } from "./chapter-5/83-fragments-of-voice";
import { impossibleTimeline } from "./chapter-5/84-impossible-timeline";
import { floorPlan404 } from "./chapter-5/85-floor-plan-404";
import { noSimCard } from "./chapter-5/86-no-sim-card";
import { previousStrangers } from "./chapter-5/87-previous-strangers";
import { systemUpdate } from "./chapter-5/88-system-update";
import { originalImage } from "./chapter-5/89-original-image";
import { digitalGuestbook } from "./chapter-5/90-digital-guestbook";
import { incomingFromYou } from "./chapter-5/91-incoming-from-you";
import { levelFolders } from "./chapter-5/92-level-folders";
import { lastWitness } from "./chapter-5/93-last-witness";
import { messageToStranger } from "./chapter-5/94-message-to-stranger";
import { firstNotification } from "./chapter-5/95-first-notification";
import { silentAssistant } from "./chapter-5/96-silent-assistant";
import { whoAreYou } from "./chapter-5/97-who-are-you";
import { everyoneTyping } from "./chapter-5/98-everyone-typing";
import { originalSender } from "./chapter-5/99-original-sender";
import { kos404Finale } from "./chapter-5/100-dont-answer";

/** Ordered campaign levels. Add the next chapter file here when it exists. */
export const CAMPAIGN: LevelDef[] = [
  wrongNumber,
  unsentMessage,
  lastPhoto,
  missedCall,
  threeThirtyThree,
  mothersContact,
  sevenSeconds,
  delivered,
  shoppingList,
  unknownWifi,
  lastGroupMessage,
  tomorrowsAppointment,
  wallpaper,
  hiddenAlbum,
  lastRide,
  doorstep,
  openTabs,
  duplicateFace,
  lastOnline,
  room404,
  group404,
  archived,
  sharedMemories,
  renamedContact,
  callRecording,
  searchHistory,
  roomRent,
  smartLock,
  movingLocation,
  cctvBackup,
  lostCat,
  theInvitation,
  theLandlord,
  foreignLanguage,
  brokenConversation,
  twoDevices,
  recentlyDeleted,
  panorama,
  scheduledPost,
  doNotReply,
  screenTime,
  notificationGhost,
  screenshotInside,
  mirrorText,
  frequency,
  differentTimezone,
  notesHistory,
  wrongTimestamp,
  unknownFile,
  someoneTookAPicture,
  suggestedWords,
  focusMode,
  nearbyDevice,
  hiddenNetwork,
  fileNames,
  uninstalled,
  autoReply,
  permissionDenied,
  callWithoutContact,
  offlineMessage,
  parallelPhone,
  contactWeb,
  typing,
  dontHangUp,
  messageAtMidnight,
  residentsOnly,
  livePhoto,
  wrongFloor,
  batteryAtOne,
  emergencyContacts,
  threeConversations,
  twoTruths,
  keyboardSwitch,
  untrustedReply,
  myOwnNumber,
  backdated,
  elevatorVoice,
  missingPoll,
  frontCamera,
  stillOnline,
  sevenFoundPhones,
  connectionMap,
  fragmentsOfVoice,
  impossibleTimeline,
  floorPlan404,
  noSimCard,
  previousStrangers,
  systemUpdate,
  originalImage,
  digitalGuestbook,
  incomingFromYou,
  levelFolders,
  lastWitness,
  messageToStranger,
  firstNotification,
  silentAssistant,
  whoAreYou,
  everyoneTyping,
  originalSender,
  kos404Finale,
];
