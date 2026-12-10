import { MEETING_TYPES, meetingTypes } from './format.js';

export function readCatalogueType(value) {
  return MEETING_TYPES.includes(value) || value === '__untyped' ? value : null;
}

export function filterCatalogueType(meetings, type) {
  if (!readCatalogueType(type)) return meetings;
  return meetings.filter((meeting) => {
    const types = meetingTypes(meeting);
    return type === '__untyped' ? types.length === 0 : types.includes(type);
  });
}
