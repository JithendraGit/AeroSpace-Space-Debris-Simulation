// frontend/src/chat/knowledgeSimple.mjs  (plain-language versions used by the Simple level)
export const SIMPLE = {
  overview: 'This website shows real pieces of space junk circling Earth, using real tracking data. Click one to see where it is, what pushes on it, and what part of Earth is underneath it.',
  'real-data': 'The objects are real. We download their orbits from CelesTrak, a public tracking site, and use a standard method called SGP4 to find where each one is right now. We only use a sample from four famous breakups, not every piece of junk.',
  approximations: 'Some things are estimates, not measurements. We guess how heavy each piece is from its size, our atmosphere model is simple, and the crash and landing numbers are for illustration only.',
  rk4: 'To follow an orbit, the computer takes tiny time steps. RK4 is a smarter way to take each step, so mistakes stay much smaller than with the basic method. It is like tracing a curve with many short straight pieces, but placing each piece more cleverly.',
  j2: 'Earth is a little fat around the middle. That bulge slowly twists tilted orbits around, a bit like a wobbling top. Some orbits are tuned so the twist matches Earth traveling around the Sun.',
  drag: 'Even very high up there are a few air particles. They slowly slow the junk down, so it sinks lower. Low orbits sink fast, and near about 120 km the air heats the object so much that it burns up.',
  sgp4: 'SGP4 is the standard recipe for predicting where a satellite is from its published orbit numbers. We use it to start each object in the right place, and we compare our own calculations against it. Neither one is perfect.',
  kessler: 'Kessler syndrome means crashes make more pieces, and more pieces cause more crashes. If you double the junk in an orbit, crashes become about four times more likely there. We show where our sample sits, but we do not simulate a chain reaction.',
  reentry: 'When junk falls into thick air it gets very hot, glows, and usually breaks up and burns around 78 km high. Our crash story is an illustration, not a prediction of where anything will land.',
  validation: 'We tested our main program against known physics and it passed. We have not yet checked the website against real recorded reentry dates, and we do not claim to beat the standard tools.',
  sky: 'The Sun, Moon and planets are in the right directions in the sky. Sizes and distances are exaggerated so you can see them, except the Moon, which is true size and distance.',
  'solar-view': 'This shows the Sun in the middle and the planets on their real orbits for the date on screen. Earth is the blue dot. You can squeeze the distances to fit everything, or use true scale to see how empty space is.',
  'mass-effects': 'Gravity pulls every object the same way no matter how heavy it is. But air drag and sunlight push on the surface, so a heavier object of the same size gets pushed less and stays up longer.',
  'collision-energy': 'A crash gets more violent with both weight and speed. Debris moves about 10 kilometers every second, so even a pebble-sized piece hits with a huge amount of energy.',
  'why-debris': 'Junk in orbit moves incredibly fast, so even a small piece can damage a satellite. Crashes make more pieces, and sometimes satellites have to move out of the way.',
  howto: 'Click a glowing dot to pick a piece of junk. The panel on the right shows facts about it. Use the buttons at the top left to see the solar system or take a tour.',
};