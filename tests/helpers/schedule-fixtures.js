export function classRow(overrides = {}) {
  return {
    courseCode: "FIC 1101-A01",
    courseName: "Maps and Measurements",
    component: "Lecture",
    componentDay: "Friday",
    componentTime: "9:00AM - 10:00AM",
    room: "Demo Hall 101",
    instructor: "Alex Example",
    startDate: "03/04/2026",
    endDate: "03/20/2026",
    ...overrides,
  };
}

export function examRow(overrides = {}) {
  return {
    courseCode: "FIC 1101-A00",
    description: "Maps and Measurements",
    examType: "Final",
    examDate: "12/09/2030",
    schedule: "9:00AM - 12:00PM",
    room: "Demo Hall 101",
    ...overrides,
  };
}
