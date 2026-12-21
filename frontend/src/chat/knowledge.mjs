import { EXTRA_KB } from './knowledgeExtra.mjs';
// frontend/src/chat/knowledge.mjs
// Single source of truth for the chatbot: used by the website (offline mode) and the Node server (AI prompt).
// EDIT THIS FILE as the project changes. Keep every entry honest.

export const STATUS_LABEL = {
  real: 'REAL', approx: 'APPROXIMATE', illustrative: 'ILLUSTRATIVE', concept: 'CONCEPT', planned: 'PLANNED',
};

const BASE_KB = [
  { id: 'overview', title: 'What the project is', status: 'real',
    k: ['what is', 'project', 'overview', 'about', 'purpose', 'goal', 'explain your'],
    text: 'This project simulates how tracked pieces of orbital debris move and eventually reenter, and shows what part of Earth each object can affect. A C11 engine integrates orbits with RK4, and a React and Three.js website visualizes about 2,700 real catalogued objects from live CelesTrak data. For a selected object it shows the patch of Earth below it, the forces acting on it, and an illustrative reentry impact story.' },
  { id: 'c-engine', title: 'The C engine and what was tested', status: 'real',
    k: ['c engine', 'c11', 'validated', 'test', 'conservation', 'two-body', 'libcurl', 'iss', 'raan test', 'validation'],
    text: 'The core engine is written in C11. It integrates orbits with fourth-order Runge-Kutta at a 0.001 s step using point-mass gravity, the J2 oblateness term and an exponential atmosphere for drag, and it can fetch live element data through libcurl. It passed a two-body conservation test, a J2 nodal-drift (RAAN) test with an error of 2.24e-3, and an end-to-end ISS run. Be ready to say what quantity that 2.24e-3 error is measured in. The website physics is a separate JavaScript implementation, not this validated C engine.' },
  { id: 'js-engine', title: 'The website physics engine', status: 'real',
    k: ['javascript', 'website', 'worker', 'forces', 'third-body', 'srp', 'solar radiation', 'euler', 'integrator', 'web worker'],
    text: 'The website uses its own JavaScript physics engine in a web worker: point-mass gravity, zonal harmonics J2 to J4, drag against a rotating atmosphere, Sun and Moon third-body gravity, and solar radiation pressure with an Earth shadow. Integrators are Euler, midpoint (RK2) and RK4, and objects count as reentered below 100 km altitude. It has not yet been cross-checked against the C engine. A WebAssembly bridge to do that is planned.' },
  { id: 'real-data', title: 'Where the data comes from', status: 'real',
    k: ['data', 'real', 'celestrak', 'catalog', 'satcat', 'source', 'api', 'noaa', 'where does', 'tle', 'elements'],
    text: 'The object catalog is real. A Node script downloads orbital elements from CelesTrak for debris from four events (FENGYUN 1C, IRIDIUM 33, COSMOS 2251, COSMOS 1408), plus SATCAT metadata (owner, type, radar cross-section, launch date) and NOAA space weather. At load, each object position and velocity come from running SGP4 (the satellite.js library) at the current time, and our integrator takes over from that state. Every download is logged with its URL and timestamp in meta.json. It is a sample of the catalog, not all tracked objects.' },
  { id: 'approximations', title: 'What is estimated, not measured', status: 'approx',
    k: ['approximate', 'estimate', 'limitation', 'limits', 'mass', 'size', 'area', 'bstar', 'b*', 'atmosphere', 'nrlmsise', 'weakness', 'biggest'],
    text: 'Estimated, not measured: area-to-mass comes from the SGP4 drag term B* (Cd times A over m equals 2 B* divided by 0.15696615) and only recovers that combination; object size comes from radar cross-section; mass uses an illustrative density formula; the atmosphere is a tabulated exponential model with a simple day-side bulge, not NRLMSISE-00; impact and casualty numbers come from an illustrative model, not from the C engine.' },
  { id: 'rk4', title: 'Why RK4', status: 'concept',
    k: ['rk4', 'runge', 'kutta', 'euler', 'integrat', 'step', 'order', 'accuracy'],
    text: 'Runge-Kutta 4 samples the force four times per step and combines them, so its error shrinks roughly with the fourth power of the step size, while Euler only improves with the first power. The Integrator Lab shows this: with the same 60 s step, Euler drifts away from a fine-step reference while RK4 stays close, which is why orbit codes avoid plain Euler.' },
  { id: 'j2', title: 'J2 and sun-synchronous orbits', status: 'concept',
    k: ['j2', 'oblate', 'bulge', 'flatten', 'raan', 'precession', 'node', 'sun-synchronous', 'sun synchronous', 'fengyun'],
    text: 'Earth is slightly flattened, described by the J2 coefficient (about 1.08e-3). It makes an orbit ascending node drift at a rate of minus 1.5 times J2 times (Earth radius divided by the semi-latus rectum) squared times the mean motion times the cosine of the inclination. Near 98 degrees inclination the node drifts east by about 0.9856 degrees per day, matching the Sun apparent motion, which makes the orbit sun-synchronous. FENGYUN 1C debris sits near 98.85 degrees inclination.' },
  { id: 'drag', title: 'Atmospheric drag', status: 'concept',
    k: ['drag', 'density', 'decay', 'f10.7', 'solar activity', 'solar flux', 'reentry heating', 'scale height'],
    text: 'Drag acceleration is one half times air density times drag coefficient times area over mass times speed squared, opposite the velocity relative to the rotating air. Density falls roughly exponentially with altitude, so orbits decay slowly at 800 km and quickly below about 300 km, and high solar activity (F10.7) heats and expands the upper atmosphere, raising density. Around 120 km, reentry heating takes over.' },
  { id: 'sgp4', title: 'TLE, GP data and SGP4', status: 'concept',
    k: ['sgp4', 'tle', 'omm', 'mean element', 'osculating', 'compare', 'comparison', 'accuracy', 'beat', 'better than'],
    text: 'A TLE or OMM holds mean elements fitted for the SGP4 model, not an exact position, so using them directly as a starting state is wrong. We propagate with SGP4 to get a position and velocity at the start time and use that as our initial state. SGP4 is itself a model with limited accuracy (commonly around a kilometer at epoch, growing over days; check a reference before quoting), so the SGP4 panel shows a difference between two models, not an error against truth. We do not claim to beat SGP4.' },
  { id: 'frames', title: 'Frames and constants', status: 'approx',
    k: ['frame', 'teme', 'wgs', 'constant', 'coordinate', 'gmst', 'axes', 'j2000'],
    text: 'SGP4 outputs coordinates in the TEME frame and uses WGS-72 constants. Our engine is treated as using an equivalent inertial frame and may use WGS-84 style constants, so part of any difference against SGP4 can come from frame and constant mismatches rather than missing physics. In the scene, one unit is one Earth radius, inertial (x, y, z) is drawn as (x, z, minus y), and Earth rotates by the Greenwich sidereal angle.' },
  { id: 'kessler', title: 'Kessler syndrome', status: 'concept',
    k: ['kessler', 'cascade', 'collision', 'density', 'overcrowd', 'n squared', 'chain reaction'],
    text: 'Kessler syndrome (Kessler and Cour-Palais, 1978) is the idea that collisions create fragments that cause more collisions. In a simple gas-like model the collision rate in an altitude shell scales with the square of the object density, so doubling the debris in a shell roughly quadruples its collision rate. The density panel shows spatial density by altitude for our sample, which is only four breakup events, so it shows where these clouds are, not the true overall collision risk, and it does not simulate a cascade.' },
  { id: 'events', title: 'The four breakup events', status: 'real',
    k: ['fengyun', 'iridium', 'cosmos', 'asat', 'anti-satellite', 'event', '2007', '2009', '2021', 'breakup'],
    text: 'FENGYUN 1C was destroyed in a 2007 Chinese anti-satellite test, creating thousands of tracked fragments. IRIDIUM 33 and COSMOS 2251 collided on 10 February 2009. COSMOS 1408 was destroyed in a 2021 Russian anti-satellite test. Their debris clouds are the four groups in our catalog.' },
  { id: 'reentry', title: 'Reentry and the impact view', status: 'illustrative',
    k: ['reentry', 'impact', 'casualty', 'breakup height', '78 km', 'footprint', 'survive', 'burn up', 'explain impacts', 'land'],
    text: 'In the impact view, an object slows in thin air from about 120 km, heats, and typically breaks up near 80 km in our model (it varies by object type and mass); fragments are then tracked to a ground footprint. Survival fraction, footprint and expected casualties come from an illustrative model, not from the C engine or an agency tool, so it cannot predict real landing locations. For context, NASA limits the casualty risk of an uncontrolled reentry to 1 in 10,000 (check the current NASA-STD-8719.14 before quoting).' },
  { id: 'validation', title: 'Validation status', status: 'real',
    k: ['validation', 'validate', 'verified', 'proof', 'how do you know', 'correct', 'trust'],
    text: 'Done: the C engine passed conservation and J2 drift tests and an ISS run, and the Integrator Lab shows RK4 beating Euler. Not yet done: cross-checking the JavaScript engine against the C engine, and comparing predicted decay dates with real ones. We do not claim to beat SGP4. The SGP4 panel compares two models; neither is ground truth.' },
  { id: 'sky', title: 'Sun, Moon and planets backdrop', status: 'approx',
    k: ['sun', 'moon', 'planet', 'jupiter', 'saturn', 'mars', 'neptune', 'uranus', 'venus', 'mercury', 'backdrop', 'ephemeris', 'jpl'],
    text: 'The sky backdrop uses real directions. The Sun and Moon come from the same low-precision ephemeris the force model uses. The planets use JPL approximate Keplerian elements (Standish, valid 1800 to 2050) with errors of tens to hundreds of arcseconds. Sun and planet sizes and distances are exaggerated for visibility. Only the Moon is drawn at its true distance and size.' },
  { id: 'space-weather', title: 'Space weather data', status: 'planned',
    k: ['space weather', 'kp', 'f10.7', 'noaa', 'swpc', 'geomagnetic', 'solar flux'],
    text: 'Real F10.7 solar flux and Kp index are downloaded from NOAA SWPC by the data script. At the moment they are collected data and are not yet driving the atmosphere density. Connecting them is planned, so do not claim that drag responds to live space weather yet.' },
  { id: 'monte-carlo', title: 'Reentry forecast (Monte Carlo)', status: 'approx',
    k: ['monte carlo', 'forecast', 'uncertainty', 'spread', '30 run', 'probabil'],
    text: 'The reentry forecast runs 30 Monte Carlo runs so the answer is a spread of outcomes rather than one number. The student must confirm which inputs are perturbed and by how much (check mc.worker.js) before describing it to judges.' },
  { id: 'ownership', title: 'Ownership chart', status: 'real',
    k: ['ownership', 'country', 'countries', 'owner', 'blame', 'who is responsible'],
    text: 'The ownership chart counts tracked pieces by the SATCAT owner of the parent object for the four breakup events. It shows whose satellites were destroyed, not who is responsible for debris overall, and it is not the full catalog.' },
  { id: 'mitigation', title: 'Debris mitigation rules', status: 'concept',
    k: ['mitigation', 'rule', 'guideline', '25 year', '25-year', 'fcc', 'five year', 'removal', 'cleanup', 'solution'],
    text: 'Common guidance is to remove spacecraft from low orbit within 25 years of mission end (IADC guideline), and the US FCC adopted a five-year rule for new low-Earth-orbit satellites in 2022. Active debris removal is being developed. Verify current rules before citing.' },
  { id: 'future', title: 'Future work', status: 'planned',
    k: ['future', 'next', 'more time', 'improve', 'plan', 'wasm', 'webassembly', 'space-track'],
    text: 'Planned work: a WebAssembly bridge so the website runs the validated C engine, a C-versus-JavaScript cross-check, validation against real decay dates, driving the atmosphere with real space weather, a larger catalog from Space-Track, and sensitivity and uncertainty analysis.' },
];

export const SUGGESTIONS = [
  'What is real and what is approximate?',
  'How do you know your integrator is correct?',
  'Explain J2 simply',
  'What is Kessler syndrome?',
  'Why not just use SGP4?',
  'What are the limits of this project?',
];

export const JUDGE_QUESTIONS = [
  { q: 'Your RK4 and SGP4 disagree by kilometers after a day. Which one is wrong?',
    points: ['Neither is ground truth: both are models', 'Different forces, WGS-72 versus WGS-84 constants, SGP4 drag via B*', 'Real truth needs observations or precise ephemerides'] },
  { q: 'Why not just use SGP4?',
    points: ['SGP4 is a fast fitted model; ours exposes each force so you can test perturbations', 'Be honest: we do not claim better accuracy', 'We use SGP4 to start our integration from a correct state'] },
  { q: 'How do you know your integrator is correct?',
    points: ['Two-body conservation test and J2 RAAN drift test against theory', 'Integrator Lab: error scaling Euler versus RK2 versus RK4', 'Honest gap: JavaScript engine not yet cross-checked against the C engine'] },
  { q: 'Where do the mass and size of each debris object come from?',
    points: ['Size from radar cross-section, mass from an illustrative density formula', 'Area-to-mass from B*, which only gives Cd*A/m', 'So impact numbers are illustrative, not measured'] },
  { q: 'What is the biggest limitation of your project?',
    points: ['Simple atmosphere model instead of NRLMSISE-00', 'Estimated area and mass', 'JavaScript physics not yet validated against the C engine', 'Catalog is a sample of four events, no decay-date validation yet'] },
  { q: 'What does J2 do, and how did you test it?',
    points: ['Equatorial bulge makes the orbit node drift', 'Rate formula with cos(inclination); sun-synchronous orbits near 98 degrees', 'RAAN drift test with error 2.24e-3: say what it is relative to'] },
  { q: 'Why does atmospheric density matter so much for decay prediction?',
    points: ['Drag is proportional to density', 'Density is roughly exponential in altitude and varies with solar activity', 'Uncertain density means uncertain decay time, hence the Monte Carlo spread'] },
  { q: 'What is Kessler syndrome, and does your project show it?',
    points: ['Collision rate scales with density squared', 'Our panel shows density by altitude for a sample only', 'We do not simulate a cascade'] },
  { q: 'Is your data real?',
    points: ['Elements from CelesTrak, metadata from SATCAT, fetch logged with timestamps', 'Initial states via SGP4', 'But it is a sample and several properties are estimated'] },
  { q: 'Why can you not use TLE mean elements directly as a starting state?',
    points: ['They are mean elements tuned to SGP4, not osculating', 'Using them as position and velocity gives a wrong orbit', 'We propagate with SGP4 first'] },
  { q: 'Could your tool predict where a piece of debris will land?',
    points: ['No: the impact model is illustrative', 'Real predictions need high-fidelity atmosphere, attitude and uncertainty ellipses', 'We show a concept, not a forecast'] },
  { q: 'What would you do next with more time?',
    points: ['Validate against real decay dates', 'WebAssembly bridge to the C engine and cross-check', 'Drive density with real space weather', 'Full Space-Track catalog'] },
];

export const KB = [...BASE_KB, ...EXTRA_KB];

function rank(q) {
  const s = q.toLowerCase(), out = [];
  for (const e of KB) {
    let sc = 0;
    for (const w of e.k) if (s.includes(w)) sc += w.length > 4 ? 2 : 1;
    if (sc > 0) out.push({ e, sc });
  }
  return out.sort((a, b) => b.sc - a.sc);
}

export function relatedTopics(q, n = 3) {
  return rank(q).slice(1, n + 1).map((r) => r.e.title);
}

export function answerOffline(q) {
  const r = rank(q);
  if (!r.length) {
    return 'I do not have an offline answer for that. Try asking about: ' + KB.slice(0, 10).map((e) => e.title).join(', ') + '.';
  }
  const best = r[0].e;
  return `${best.text}\n\nStatus: ${STATUS_LABEL[best.status]}. (Offline answer from the project notes.)`;
}

export function buildSystemPrompt({ mode = 'explain', level = 'technical', context = '' } = {}) {
  const facts = KB.map((e) => `- [${STATUS_LABEL[e.status]}] ${e.title}: ${e.text}`).join('\n');
  const rules = [
    'You are the assistant on the website of a student science-fair project called AeroSpace Space Debris Simulation. Visitors include science-fair judges, teachers and the public.',
    'You may answer: (1) questions about this project, its data, methods, results and limits; (2) general questions about space debris, orbital mechanics, the atmosphere, reentry and the solar system; (3) how to use the website. For anything else, politely say you can only help with space debris and this project.',
    'Keep project facts and general knowledge clearly separate: say "In this project" for project facts and "In general" for general knowledge. Use the PROJECT FACTS below for anything about the project.',
    'Always be honest about what is REAL, APPROXIMATE, ILLUSTRATIVE or PLANNED. Never claim the project beats SGP4, is validated against real decay dates, or that the JavaScript engine is the validated C engine.',
    'Do not invent numbers, test results or sources. For general-knowledge figures, say they should be verified before citing. If you are not sure, say so.',
    'Do not give instructions for destroying satellites or creating debris; decline politely.',
    'Write plain text with short paragraphs. You may use **bold** and lines starting with "- " for lists. No headings. Usually 80 to 170 words.',
  ];
  const levelText = level === 'simple'
    ? 'AUDIENCE: a curious visitor with no physics background. Short sentences, no equations, use everyday analogies.'
    : 'AUDIENCE: a technical judge. Use correct terms and equations where helpful, and state assumptions and limits.';
  const modeText = mode === 'practice'
    ? 'PRACTICE MODE: act as a tough but fair science-fair judge. Ask exactly ONE question at a time about this project. After the student answers, give brief feedback (what was strong, what is missing, any overclaim) and then ask the next question. If the student says start, ask the first question.'
    : 'EXPLAIN MODE: answer the question clearly. When useful, end with one short line starting with "A judge might ask:" and a likely follow-up question.';
  const ctx = context ? `\n\nCURRENT STATE OF THE APP: ${context}` : '';
  return `${rules.join('\n')}\n\n${levelText}\n${modeText}\n\nPROJECT FACTS:\n${facts}${ctx}`;
}