// The login by email, made up on this device: no mail is sent, any code but 000000 works, and nothing leaves this device.
import { fake, raw } from "./state.js";

// Is it switched on? undefined: as the site has it
export const loginSwitch = () => (fake("login") ? true : undefined);
