import { prepareEngine } from "./bridge";
import { restoreMotionPreference } from "./motion";

// Main window only. Start the sidecar before evaluating the React page modules.
restoreMotionPreference();
prepareEngine();
