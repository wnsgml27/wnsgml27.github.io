// ---------------------------------------------------------------
// The reading log. Add one line per book and the shelf, the counts
// and the calendar all update by themselves. Order doesn't matter.
//
//   { title: "Book title", author: "Author", start: "2027-01-03", end: "2027-01-09",
//     pages: 240, rating: 4, color: "#2f7d5b", cover: "covers/book-title.jpg" },
//
// title   required
// start   first day of reading. Leave out to show only the day you finished.
// end     day you finished. Leave out while you are still reading it
//         (the calendar bar then runs up to today).
// pages   optional. Thicker books get a thicker spine.
// rating  optional, 1 to 5 stars.
// color   optional, color of the spine and calendar bar. Picked for you if left out.
// cover   optional picture. Without one, a plain cover is drawn in the book's color.
// ---------------------------------------------------------------
const books = [
];

// Optional: how many books you want to read in a year, for example { 2027: 30 }
const readingGoals = {
};
