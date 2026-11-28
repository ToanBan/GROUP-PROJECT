/** Helpers shared by the Vibrant Creative layouts. */
module.exports = {
  top: 1.75, bottom: 6.7,
  /** Role of the i-th accent in rotation, plus a readable text role on top of it. */
  accent(c, i) {
    const rot = c.style.rotateAccents;
    const role = rot[i % rot.length];
    return { role, fill: c.color[role], text: c.isLight(role) ? c.color.navy : c.color.white, hex: c.theme.palette[role] };
  },
};
