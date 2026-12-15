/** Public surface of the UI package. Presentational only — no billing logic. */
/** Consumers import the stylesheet via `@snappdong/ui/styles.css`. */

export { fa, type Strings } from "./farsi/strings.js";
export { formatToman, toFarsiDigits, formatQty } from "./formatters/money.js";
export { Icon, type IconName } from "./components/Icon.js";
export {
  Header,
  HeaderAction,
  UnsupportedSite,
  PermissionRequired,
  NotAuthenticated,
  Loading,
  NoActiveOrder,
  ErrorScreen,
} from "./components/StateScreens.js";
export { InvoiceSummary } from "./components/InvoiceSummary.js";
export { SplitEditor, type SplitEditorProps } from "./components/SplitEditor.js";
export { ReorderList } from "./components/ReorderList.js";
