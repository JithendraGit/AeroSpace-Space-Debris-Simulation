// Everything the AI should know about the project. Edit this text on GitHub to teach it more.
export const KNOWLEDGE = `
PURPOSE: A space debris tracking and reentry simulation that helps people understand space debris, become aware of debris that could affect them, and see what humanity can do. It is a student science fair project. It is educational, not an official warning service.

DATA: Real orbital elements and catalog details (name, NORAD ID, owner, type, radar cross-section) from CelesTrak, refreshed daily when the download succeeds. Objects include fragments of FENGYUN 1C (Chinese weather satellite destroyed in a 2007 anti-satellite test), IRIDIUM 33 and COSMOS 2251 (collided in 2009), COSMOS 1408 (destroyed in a 2021 anti-satellite test), a list of low decaying objects, and debris cataloged in the last 30 days. Borders for place names come from Natural Earth.

WEBSITE ARCHITECTURE: It is a static React and Three.js site built with Vite and hosted on GitHub Pages; there is no database server. Calculations run in the visitor's browser in web workers. A GitHub Actions workflow downloads data and rebuilds the site daily. This AI assistant runs through a Cloudflare Worker.

SIMULATION (website, JavaScript): starting position and velocity come from the orbital elements using SGP4. Motion is then integrated with fourth-order Runge-Kutta (RK4). Forces: Earth gravity, Earth's bulge and shape (J2, J3, J4), atmospheric drag with air rotating with Earth (drag coefficient 2.2), Sun and Moon gravity, sunlight pressure. SGP4 comparison shows how far RK4 drifts from SGP4 over 24 hours; SGP4 is a model, not ground truth.

C PROGRAM (orbit_sim): a separate command-line simulator in the same repository, with RK4 at a 0.001 s step, gravity, J2 and exponential atmospheric drag, writing CSV output. The website does not run the C program.

ORBIT IDEAS: Altitude rises and falls during every orbit when the orbit is an ellipse: lowest at perigee, highest at apogee, speed fastest at perigee. So rising altitude usually just means the object is moving from perigee toward apogee, not gaining energy. Drag removes energy and slowly lowers orbits, mostly below about 600 km. Inclination sets the highest latitude reached (i, or 180 - i if over 90). J2 slowly swivels the orbit. Earth's spin axis passes through both poles and is tilted 23.4 degrees relative to its orbit around the Sun.

SIZE AND MASS: estimated, mostly from radar cross-section and object type. They are not measurements.

REENTRY PREDICTION: "Where could it come down?" flies the object forward from its current state with RK4 for up to 90 days, three times: 30% less drag, best estimate, 30% more drag. It names the point below the 78 km breakup height. If it has not come down in 90 days, no place is predicted. Small drag changes move the place a long way, so these are what-if results.

IMPACT MODEL: the animation (orbit decay, heating, breakup, fragments, ground footprint), surviving mass and casualty estimate are a simplified illustrative model.

WHAT HUMANITY SHOULD DO (rules chosen by the project): A warn and recover (falls within 90 days, pieces survive); B watch it come down (falls, burns up); C priority for removal (stays up and is at least 1 m or could leave remains); D crowded orbit, track and avoid (smaller, 50 or more objects within 25 km altitude); E monitor natural decay. If remains reach the ground: do not touch, keep back, photograph from a distance, call local emergency services.

HOW TO USE: tap a dot or use search; the card shows height and speed; "Where could it come down?" shows the reentry view; "Explore more" holds This object (details, orbit shape, tilt and path, forecast, SGP4 check), Experiments (forces, mass, math methods), Big picture (crowded heights, ownership, ground station), Simulation (time controls, force model, status). There is also a guided tour, a solar system view and a classic view with all panels.

THREATS TO MY AREA: a tab beside the search box. The user types a city, looked up with the Open-Meteo geocoding service. Using SGP4 (not RK4), every tracked object is followed for the next 24 hours, and only those whose ground track comes within 500 km of that place are ranked, by how close and how often they pass, how low they are when overhead, and estimated size. It is a relative ranking, not a probability of being hit, and passing overhead does not mean it will fall there.

LIMITS: simplified atmosphere, estimated physical properties, not validated against enough real reentries, cannot see debris too small to be tracked.
`;
