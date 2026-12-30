// Where the landing changes to a phone's, as landing.css has it. Asked of the browser, which counts the scrollbar as the
// style sheet does; the page's own width leaves it out.

export const PHONE = '(max-width: 760px)';

export const isPhone = () => matchMedia(PHONE).matches;
