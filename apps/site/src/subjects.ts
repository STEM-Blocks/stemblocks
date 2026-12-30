/** The page of each category of the gallery. The categories and their blocks are in packages/studio/src/catalog.ts. */
import { word } from "./i18n/word.ts";

export type Subject = { /** The address: /subjects/mechanics */ slug: string; /** The category */ field: string; /** What people search for. Heading and title of the page */ title: string; about: string };
export const SUBJECTS: readonly Subject[] = [
  { slug: "mechanics", field: "Mechanics", title: word("Mechanics simulations"),
    about: word("Forces, motion and machines that you can run and change. Throw a ball, race a ring against a drum, bend a beam until it sags, or follow a piston through one turn of its crank. Change a mass or a length and see which forces and motions change.") },
  { slug: "vibration-and-waves", field: "Vibration and waves", title: word("Vibration and wave simulations"),
    about: word("Springs, strings and waves in motion. See two carts pass their energy back and forth, find the frequency at which a tower sways most, and touch a guitar string to see which waves are left. Change the stiffness or the damping and compare the curves.") },
  { slug: "civil-and-earth", field: "Civil and Earth", title: word("Civil engineering and earth science simulations"),
    about: word("Structures, soil and water. Drive a truck over a bridge, load a column until it buckles, and press water out of clay. The models use the methods of a first course: influence lines, stress circles and consolidation.") },
  { slug: "environment-and-weather", field: "Environment and weather", title: word("Environment and weather simulations"),
    about: word("Seasons, waves and land. Follow the Earth round the Sun and see why days grow longer, watch how water moves below a wave, and read the height of a hill from its contour lines. Move the place on Earth or the depth of the water and compare.") },
  { slug: "materials", field: "Materials", title: word("Materials science simulations"),
    about: word("How a material carries a load or freezes. Twist a stick of chalk until it cracks, bend a plank until it breaks, and cool a drop of solder through its phase diagram. Another model goes down to the channel of a transistor.") },
  { slug: "fluid-mechanics", field: "Fluids", title: word("Fluid mechanics simulations"),
    about: word("Pressure and flow that you can see. Send water through a narrow throat, sink a block to feel the buoyancy, and let a small wheel show where a flow turns. Change the speed or the diameter and read the result beside the picture.") },
  { slug: "thermodynamics", field: "Heat and energy", title: word("Thermodynamics and heat transfer simulations"),
    about: word("Engines, gases and the ways that heat travels. Follow the Otto cycle, compress a gas with and without an insulating jacket, and watch heat sink into the middle of a ball of meat.") },
  { slug: "electricity-and-electronics", field: "Electricity", title: word("Electricity and electronics simulations"),
    about: word("Circuits, fields and motors that run. Charge a capacitor, compare lamps in series and in parallel, tune a circuit to resonance, and drop a magnet through a copper pipe. Rotating fields, diodes and transistors are here too.") },
  { slug: "control-and-signals", field: "Control and signals", title: word("Control systems and signal simulations"),
    about: word("What a system does with what it is given. Tune a PID controller on a water tank, slide one signal over another to build a convolution, and sample a turning fan too slowly to see it run backwards.") },
  { slug: "chemistry", field: "Chemistry", title: word("Chemistry simulations"),
    about: word("Reactions, equilibrium and the shape of molecules. Add drops to a buffer, squeeze a gas in equilibrium, take the salt bridge out of a battery, and see why water is bent. For chemical engineers there are reactors and distillation.") },
  { slug: "biology-and-medicine", field: "Life sciences", title: word("Biology and medicine simulations"),
    about: word("The body as a set of working models. Watch pressure open and shut the valves of the heart, trigger a nerve spike, repeat a dose until its level settles, and block an enzyme with a molecule that only looks right.") },
  { slug: "optics-and-modern-physics", field: "Optics and modern physics", title: word("Optics and modern physics simulations"),
    about: word("Light, electrons and atoms. Cover half of a lens, bend a glass fibre until light leaks out, and send electrons through two slits one by one.") },
  { slug: "mathematics", field: "Mathematics", title: word("Mathematics simulations"),
    about: word("Calculus, vectors and matrices as things that move. Let a secant become a tangent, fill the area under a curve with bars, spin a curve into a bowl, and watch a matrix move the whole grid. Each picture stands next to its formula.") },
  { slug: "statistics", field: "Statistics", title: word("Statistics and probability simulations"),
    about: word("Chance that you can repeat as often as you like. Draw samples until their averages form a bell, cast confidence intervals like nets, and move the limit of a test to weigh its two errors.") },
  { slug: "industrial-engineering", field: "Industry", title: word("Industrial engineering simulations"),
    about: word("Queues, planning and quality. Fill a desk to the point where the line explodes, find the mix of products that earns the most, and choose the limit at which a filling machine raises the alarm.") },
  { slug: "computer-science", field: "Computing", title: word("Computer science and data simulations"),
    about: word("Algorithms and data, one step at a time. Follow Dijkstra’s algorithm over a map, race two ways to sort, and watch two senders share one narrow road through the network.") },
];
export const subjectOf = (field: string): Subject | undefined => SUBJECTS.find((s) => s.field === field);
