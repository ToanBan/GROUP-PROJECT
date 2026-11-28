/**
 * Minimal Academic grid — an editorial two-column page:
 *   left "margin column" (section number, kicker, title, then supporting notes)
 *   right main column for the content. Separation is whitespace + hairlines, no boxes.
 */
module.exports = {
  sx: 0.6, sw: 3.3,     // side column
  sideTop: 3.6,         // first free y in the side column, below the title
  mx: 4.45, mw: 8.283,  // main column
  top: 0.6, bottom: 6.7,
};
