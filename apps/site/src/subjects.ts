/** The page of each category of the gallery. The categories and their blocks are in packages/studio/src/catalog.ts. */
import { word } from "./i18n/word.ts";

export type Subject = { /** The address: /subjects/mechanics */ slug: string; /** The category */ field: string; /** What people search for. Heading and title of the page */ title: string; about: string };
export const SUBJECTS: readonly Subject[] = [
  { slug: "mechanics", field: "Mechanics", title: word("Mechanics simulations"),
    about: word("Forces, motion and machines that you can run and change. Throw a ball, race a ring against a drum, bend a beam until it sags, or follow a piston through one turn of its crank. Each model solves its equations while you watch, so a new mass or length changes the motion at once.") },
  { slug: "vibration-and-waves", field: "Vibration and waves", title: word("Vibration and wave simulations"),
    about: word("Springs, strings and waves in motion. See two carts pass their energy back and forth, find the frequency at which a tower sways most, and touch a guitar string to see which waves are left. Change the stiffness or the damping and compare the curves.") },
  { slug: "civil-and-earth", field: "Civil and Earth", title: word("Civil engineering and earth science simulations"),
    about: word("Structures, soil and water. Drive a truck over a bridge, load a column until it buckles, let rain into a slope, and pump a well to see how far the water level falls. The models use the methods of a first course: influence lines, slices, consolidation and the Theis equation.") },
  { slug: "materials", field: "Materials", title: word("Materials science simulations"),
    about: word("How a material carries a load, conducts heat or freezes. Twist a stick of chalk until it cracks, compare a solid shaft with a tube, and cool a drop of solder through its phase diagram. Other models go down to the bond between two atoms and the channel of a transistor.") },
  { slug: "fluid-mechanics", field: "Fluids", title: word("Fluid mechanics simulations"),
    about: word("Pressure and flow that you can see. Send water through a narrow throat, open a tap and follow the pressure along the pipe, sink a block to feel the buoyancy, and blow wind over a round roof. Change the speed or the diameter and read the result beside the picture.") },
  { slug: "thermodynamics", field: "Heat and energy", title: word("Thermodynamics and heat transfer simulations"),
    about: word("Engines, refrigerators and the ways that heat travels. Follow the Otto and the Rankine cycle, compress a gas with and without an insulating jacket, cut open a heat exchanger, and find out when a layer of insulation makes a cable lose more heat.") },
  { slug: "electricity-and-electronics", field: "Electricity", title: word("Electricity and electronics simulations"),
    about: word("Circuits, fields and motors that run. Charge a capacitor, compare lamps in series and in parallel, tune a circuit to resonance, and drop a magnet through a copper pipe. Three-phase power, induction motors, diodes and transistors are here too.") },
  { slug: "control-and-signals", field: "Control and signals", title: word("Control systems and signal simulations"),
    about: word("What a system does with what it is given. Tune a PID controller on a water tank, slide one signal over another to build a convolution, and sample a turning fan too slowly to see it run backwards.") },
  { slug: "chemistry", field: "Chemistry", title: word("Chemistry simulations"),
    about: word("Reactions, equilibrium and the shape of molecules. Add drops to a buffer, squeeze a gas in equilibrium, take the salt bridge out of a battery, and see why water is bent. For chemical engineers there are reactors, distillation and a heat exchanger.") },
  { slug: "biology-and-medicine", field: "Life sciences", title: word("Biology and medicine simulations"),
    about: word("The body as a set of working models. Watch pressure open and shut the valves of the heart, trigger a nerve spike, repeat a dose until its level settles, and block an enzyme with a molecule that only looks right.") },
  { slug: "optics-and-modern-physics", field: "Optics and modern physics", title: word("Optics and modern physics simulations"),
    about: word("Light, electrons and atoms. Cover half of a lens, bend a glass fibre until light leaks out, send electrons through two slits one by one, and let a needle feel atoms without touching them.") },
  { slug: "mathematics", field: "Mathematics", title: word("Mathematics simulations"),
    about: word("Calculus, vectors and matrices as things that move. Let a secant become a tangent, fill the area under a curve with bars, spin a curve into a bowl, and watch a matrix turn a photo. Each picture stands next to its formula.") },
  { slug: "statistics", field: "Statistics", title: word("Statistics and probability simulations"),
    about: word("Chance that you can repeat as often as you like. Shuffle data to get a p-value, draw samples until their averages form a bell, and cast confidence intervals like nets. Well-known traps are here too, such as Simpson’s paradox and survivorship bias.") },
  { slug: "industrial-engineering", field: "Industry", title: word("Industrial engineering simulations"),
    about: word("Queues, quality and planning. Fill a desk to the point where the line explodes, find the mix of products that earns the most, and see what happens when a worker corrects a machine that was not broken.") },
  { slug: "computer-science", field: "Computing", title: word("Computer science and data simulations"),
    about: word("Algorithms and data, one step at a time. Follow Dijkstra’s algorithm over a map, race two ways to sort, and rebuild a photo from a few numbers.") },
];
export const subjectOf = (field: string): Subject | undefined => SUBJECTS.find((s) => s.field === field);
