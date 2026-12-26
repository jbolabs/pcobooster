import accessMe from "./fixtures/access.me.json";
import accountsList from "./fixtures/accounts.list.json";
import accountsSelect from "./fixtures/accounts.select.json";
import catalogAdjacentPlans from "./fixtures/catalog.adjacentPlans.json";
import catalogCreatePlan from "./fixtures/catalog.createPlan.json";
import catalogOrganization from "./fixtures/catalog.organization.json";
import catalogPlan from "./fixtures/catalog.plan.json";
import catalogPlanHistory from "./fixtures/catalog.planHistory.json";
import catalogPlanNotes from "./fixtures/catalog.planNotes.json";
import catalogPlans from "./fixtures/catalog.plans.json";
import catalogPlanTemplates from "./fixtures/catalog.planTemplates.json";
import catalogPlanWindow from "./fixtures/catalog.planWindow.json";
import catalogPositions from "./fixtures/catalog.positions.json";
import catalogServiceTypes from "./fixtures/catalog.serviceTypes.json";
import catalogTeamPositions from "./fixtures/catalog.teamPositions.json";
import catalogUpdatePlan from "./fixtures/catalog.updatePlan.json";
import chordChartsCreate from "./fixtures/chordCharts.create.json";
import chordChartsCreateSong from "./fixtures/chordCharts.createSong.json";
import chordChartsLyricsSearch from "./fixtures/chordCharts.lyricsSearch.json";
import chordChartsPdf from "./fixtures/chordCharts.pdf.json";
import chordChartsSong from "./fixtures/chordCharts.song.json";
import chordChartsUpdate from "./fixtures/chordCharts.update.json";
import demoExit from "./fixtures/demo.exit.json";
import demoStart from "./fixtures/demo.start.json";
import featuresStatus from "./fixtures/features.status.json";
import feedbackSubmit from "./fixtures/feedback.submit.json";
import health from "./fixtures/health.json";
import myScheduleAddBlockout from "./fixtures/mySchedule.addBlockout.json";
import myScheduleAnswer from "./fixtures/mySchedule.answer.json";
import myScheduleBlockoutDates from "./fixtures/mySchedule.blockoutDates.json";
import myScheduleBlockouts from "./fixtures/mySchedule.blockouts.json";
import myScheduleRemoveBlockout from "./fixtures/mySchedule.removeBlockout.json";
import neededPositionsAdjust from "./fixtures/neededPositions.adjust.json";
import neededPositionsClose from "./fixtures/neededPositions.close.json";
import neededPositionsOpen from "./fixtures/neededPositions.open.json";
import peopleBlockedTimes from "./fixtures/people.blockedTimes.json";
import peopleBlockouts from "./fixtures/people.blockouts.json";
import peopleCandidateDetails from "./fixtures/people.candidateDetails.json";
import peopleDashboardActivity from "./fixtures/people.dashboardActivity.json";
import peopleDashboardPerson from "./fixtures/people.dashboardPerson.json";
import peopleDashboardRoster from "./fixtures/people.dashboardRoster.json";
import peopleMyPastYear from "./fixtures/people.myPastYear.json";
import peopleMySchedule from "./fixtures/people.mySchedule.json";
import peopleMyScheduledPlans from "./fixtures/people.myScheduledPlans.json";
import peoplePastPlans from "./fixtures/people.pastPlans.json";
import peoplePlanWindowHistory from "./fixtures/people.planWindowHistory.json";
import peoplePositionCandidates from "./fixtures/people.positionCandidates.json";
import peopleSearch from "./fixtures/people.search.json";
import peopleTeamPositions from "./fixtures/people.teamPositions.json";
/**
 * The fixture for each procedure: the Swift app's fictional fixtures
 * (`<namespace>.<procedure>.json`), copied as written. Each file is
 * `{"default": <output>, "cases": [{"match": <input subset>, "output": <output>}]}`. A test
 * checks each name is a procedure and each output decodes as its success.
 */
import planFilesList from "./fixtures/planFiles.list.json";
import planItemsCreate from "./fixtures/planItems.create.json";
import planItemsDelete from "./fixtures/planItems.delete.json";
import planItemsList from "./fixtures/planItems.list.json";
import planItemsNoteCategories from "./fixtures/planItems.noteCategories.json";
import planItemsPastSongs from "./fixtures/planItems.pastSongs.json";
import planItemsReorder from "./fixtures/planItems.reorder.json";
import planItemsSetNote from "./fixtures/planItems.setNote.json";
import planItemsUpdate from "./fixtures/planItems.update.json";
import planPeopleUpdateTimes from "./fixtures/planPeople.updateTimes.json";
import planTimesCreate from "./fixtures/planTimes.create.json";
import planTimesDelete from "./fixtures/planTimes.delete.json";
import planTimesList from "./fixtures/planTimes.list.json";
import planTimesUpdate from "./fixtures/planTimes.update.json";
import scheduleAssign from "./fixtures/schedule.assign.json";
import scheduleRemove from "./fixtures/schedule.remove.json";
import scheduleTrade from "./fixtures/schedule.trade.json";
import scheduleUpdateStatus from "./fixtures/schedule.updateStatus.json";
import sessionStatus from "./fixtures/session.status.json";
import songsAttachmentLink from "./fixtures/songs.attachmentLink.json";
import songsAttachments from "./fixtures/songs.attachments.json";
import songsHistory from "./fixtures/songs.history.json";
import songsLibrary from "./fixtures/songs.library.json";
import songsOptions from "./fixtures/songs.options.json";
import songsSchedule from "./fixtures/songs.schedule.json";
import songsSearch from "./fixtures/songs.search.json";
import songsSuggestions from "./fixtures/songs.suggestions.json";

/** The voice recordings of October 11, in `planFiles.list.json`; each plays the same tone. */
const VOICE_RECORDINGS = [
  "89003",
  "89004",
  "89005",
  "89006",
  "89011",
  "89012",
  "89013",
  "89014",
];

export const fixtureFiles = {
  "planFiles.list": planFilesList,
  "planFiles.open": {
    default: {
      ...chordChartsPdf.default,
      url: "https://fixtures.invalid/attachments/88005",
      preview: false,
    },
    cases: [
      {
        match: { attachmentId: "88001" },
        output: {
          url: "https://fixtures.invalid/attachments/88001",
          preview: false,
        },
      },
      {
        match: { attachmentId: "88004" },
        output: {
          url: "https://fixtures.invalid/attachments/88004",
          preview: false,
        },
      },
      ...VOICE_RECORDINGS.map((attachmentId) => ({
        match: { attachmentId },
        output: {
          url: "https://fixtures.invalid/attachments/88001",
          preview: false,
        },
      })),
    ],
  },
  "access.me": accessMe,
  "accounts.list": accountsList,
  "accounts.select": accountsSelect,
  "catalog.adjacentPlans": catalogAdjacentPlans,
  "catalog.createPlan": catalogCreatePlan,
  "catalog.organization": catalogOrganization,
  "catalog.plan": catalogPlan,
  "catalog.planHistory": catalogPlanHistory,
  "catalog.planTemplates": catalogPlanTemplates,
  "catalog.planWindow": catalogPlanWindow,
  "catalog.planNotes": catalogPlanNotes,
  "catalog.plans": catalogPlans,
  "catalog.positions": catalogPositions,
  "catalog.serviceTypes": catalogServiceTypes,
  "catalog.teamPositions": catalogTeamPositions,
  "catalog.updatePlan": catalogUpdatePlan,
  "chordCharts.create": chordChartsCreate,
  "chordCharts.createSong": chordChartsCreateSong,
  "chordCharts.lyricsSearch": chordChartsLyricsSearch,
  "chordCharts.pdf": chordChartsPdf,
  "chordCharts.song": chordChartsSong,
  "chordCharts.update": chordChartsUpdate,
  "demo.exit": demoExit,
  "demo.start": demoStart,
  "features.status": featuresStatus,
  "feedback.submit": feedbackSubmit,
  "health.get": health,
  "mySchedule.addBlockout": myScheduleAddBlockout,
  "mySchedule.answer": myScheduleAnswer,
  "mySchedule.blockoutDates": myScheduleBlockoutDates,
  "mySchedule.blockouts": myScheduleBlockouts,
  "mySchedule.removeBlockout": myScheduleRemoveBlockout,
  "neededPositions.adjust": neededPositionsAdjust,
  "neededPositions.close": neededPositionsClose,
  "neededPositions.open": neededPositionsOpen,
  "people.blockedTimes": peopleBlockedTimes,
  "people.blockouts": peopleBlockouts,
  "people.candidateDetails": peopleCandidateDetails,
  "people.dashboardActivity": peopleDashboardActivity,
  "people.dashboardPerson": peopleDashboardPerson,
  "people.dashboardRoster": peopleDashboardRoster,
  "people.myPastYear": peopleMyPastYear,
  "people.mySchedule": peopleMySchedule,
  "people.myScheduledPlans": peopleMyScheduledPlans,
  "people.pastPlans": peoplePastPlans,
  "people.planWindowHistory": peoplePlanWindowHistory,
  "people.positionCandidates": peoplePositionCandidates,
  "people.search": peopleSearch,
  "people.teamPositions": peopleTeamPositions,
  "planItems.create": planItemsCreate,
  "planItems.delete": planItemsDelete,
  "planItems.list": planItemsList,
  "planItems.noteCategories": planItemsNoteCategories,
  "planItems.pastSongs": planItemsPastSongs,
  "planItems.reorder": planItemsReorder,
  "planItems.setNote": planItemsSetNote,
  "planItems.update": planItemsUpdate,
  "planPeople.updateTimes": planPeopleUpdateTimes,
  "planTimes.create": planTimesCreate,
  "planTimes.delete": planTimesDelete,
  "planTimes.list": planTimesList,
  "planTimes.update": planTimesUpdate,
  "schedule.assign": scheduleAssign,
  "schedule.remove": scheduleRemove,
  "schedule.trade": scheduleTrade,
  "schedule.updateStatus": scheduleUpdateStatus,
  "session.status": sessionStatus,
  "songs.attachmentLink": songsAttachmentLink,
  "songs.attachments": songsAttachments,
  "songs.history": songsHistory,
  "songs.library": songsLibrary,
  "songs.options": songsOptions,
  "songs.schedule": songsSchedule,
  "songs.search": songsSearch,
  "songs.suggestions": songsSuggestions,
};
