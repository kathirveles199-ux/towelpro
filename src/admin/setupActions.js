// Every change in Settings and Create employee, by name. The demo applies it in the browser; the factory
// build sends the name to the server, which applies the same rule to what the database holds.
import {
  addListValue, removeListValue, addMachine, moveMachine, retireMachine, addColumn, removeColumn, assignMachine,
  updateUser, resetPin, setActive, setShift, addShift, removeShift, setOvertimeLimit,
} from './settingsRules.js';
import { addEmployee } from './rules.js';
import { people } from '../shared/settings.js';

const RULES = {
  addEmployee: (s, a, now, by) => addEmployee(s, a.d, people(s), now, by),
  updateUser: (s, a, now, by) => updateUser(s, a.id, a.form, now, by),
  resetPin: (s, a, now, by) => resetPin(s, a.id, a.pin, now, by),
  setActive: (s, a, now, by) => setActive(s, a.id, a.active, now, by),
  assignMachine: (s, a, now, by) => assignMachine(s, a.tailorId, a.machine, now, by),
  addMachine: (s, a, now, by) => addMachine(s, a.col, now, by),
  moveMachine: (s, a, now, by) => moveMachine(s, a.machine, a.dir, now, by),
  retireMachine: (s, a, now, by) => retireMachine(s, a.machine, now, by),
  addColumn: (s, a, now, by) => addColumn(s, now, by),
  removeColumn: (s, a, now, by) => removeColumn(s, a.col, now, by),
  setShift: (s, a, now, by) => setShift(s, a.form, now, by, a.shiftId),
  addShift: (s, a, now, by) => addShift(s, a.form, now, by),
  removeShift: (s, a, now, by) => removeShift(s, a.shiftId, now, by),
  setOvertimeLimit: (s, a, now, by) => setOvertimeLimit(s, a.value, now, by, a.shiftId),
  addListValue: (s, a, now, by) => addListValue(s, a.key, a.value, now, by),
  removeListValue: (s, a, now, by) => removeListValue(s, a.key, a.value, now, by),
};
export const SETUP_ACTIONS = Object.keys(RULES);
export const applySetup = (store, action, args, now, by) => RULES[action](store, args, now, by);
