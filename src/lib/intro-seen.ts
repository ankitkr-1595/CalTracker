/**
 * The intro is the launch screen: it shows once per app (or web page) launch,
 * and only when the user is signed out at launch.
 * - Log in and Sign up send a fresh launch to the intro first, so it still opens
 *   with the intro when the browser restores or autocompletes /log-in.
 * - Once the launch is over (intro shown, or the user was already signed in),
 *   logging out goes straight to Log in instead.
 */
let seen = false;

export const introSeen = () => seen;
export const markIntroSeen = () => {
  seen = true;
};
