import {
  ArrowUpRight01Icon,
  Coffee01Icon,
  HandPrayerIcon,
  Loading03Icon,
  SquareLock02Icon,
  AArrowDownIcon,
  AArrowUpIcon,
  Alert02Icon,
  AlertCircleIcon,
  ArrowDown01Icon,
  ArrowDown02Icon,
  ArrowLeft01Icon,
  ArrowLeft02Icon,
  ArrowLeftRightIcon,
  ArrowRight01Icon,
  ArrowRight02Icon,
  ArrowTurnBackwardIcon,
  ArrowUp02Icon,
  ArrowUpDownIcon,
  AudioLinesIcon,
  BubbleChatEditIcon,
  Calendar03Icon,
  Calendar04Icon,
  CalendarAdd01Icon,
  CalendarCheckIcon,
  CalendarSearchIcon,
  CalendarSyncIcon,
  CalendarUserIcon,
  Camera01Icon,
  CameraVideoIcon,
  Cancel01Icon,
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  CircleDotIcon,
  ClapperboardIcon,
  Clock01Icon,
  ComputerIcon,
  Copy01Icon,
  CopyPlusIcon,
  DashboardSquare01Icon,
  Delete02Icon,
  DragDropVerticalIcon,
  DrumIcon,
  File01Icon,
  File02Icon,
  FileImportIcon,
  FileMusicIcon,
  Files01Icon,
  FullScreenIcon,
  GuitarIcon,
  HeadphonesIcon,
  HelpCircleIcon,
  HistoryIcon,
  Image01Icon,
  InformationCircleIcon,
  Key01Icon,
  LaptopIcon,
  Layout3ColumnIcon,
  Link02Icon,
  LinkSquare02Icon,
  ListMusicIcon,
  ListPlusIcon,
  LiveStreaming02Icon,
  Logout01Icon,
  Mail01Icon,
  Menu01Icon,
  MetronomeIcon,
  MicVocalIcon,
  MinusSignCircleIcon,
  MinusSignIcon,
  Moon02Icon,
  MoreHorizontalIcon,
  Music01Icon,
  MusicNote03Icon,
  NotebookPenIcon,
  NotebookTextIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PaperclipIcon,
  PauseIcon,
  PencilEdit01Icon,
  PlayIcon,
  PlusSignIcon,
  PreferenceHorizontalIcon,
  PrinterIcon,
  Redo02Icon,
  RefreshCwIcon,
  RepeatIcon,
  Search01Icon,
  ShieldUserIcon,
  SidebarLeftIcon,
  SparklesIcon,
  Speaker01Icon,
  Sun01Icon,
  TextAlignLeftIcon,
  TextIcon,
  Tick02Icon,
  Undo02Icon,
  UnfoldMoreIcon,
  UserPlusIcon,
  UserIcon,
  UserRemove01Icon,
  UserSwitchIcon,
  UsersIcon,
  ViewIcon,
  ViewOffSlashIcon,
  WifiDisconnected01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { HugeiconsIconProps, IconSvgElement } from "@hugeicons/react";
import type { ReactElement } from "react";

/**
 * Every icon in the product, from one set (Hugeicons) with one line width. A name says what the
 * icon shows, so a screen never picks between two drawings of the same thing. Size an icon with
 * a class (or `size` where a page has no utilities); its lines stay as thick as they are at every other size. An icon is decoration next
 * to words: name the button, not the icon.
 */
export type IconProps = Omit<
  HugeiconsIconProps,
  "absoluteStrokeWidth" | "altIcon" | "icon" | "showAlt"
>;

export type Icon = (props: IconProps) => ReactElement;

const LINE_WIDTH = 1.5;

// Lets a page that shows two icons ship two icons.
/* @__NO_SIDE_EFFECTS__ */
const icon = (drawing: IconSvgElement): Icon => {
  const DrawnIcon = ({ className, ...props }: IconProps) => (
    <HugeiconsIcon
      aria-hidden
      icon={drawing}
      strokeWidth={LINE_WIDTH}
      className={`*:[vector-effect:non-scaling-stroke] ${className ?? ""}`}
      {...props}
    />
  );
  return DrawnIcon;
};

/** The parts of a drawing Hugeicons doesn't have, in its own line style. */
const line = (d: string): IconSvgElement[number] => [
  "path",
  {
    d,
    key: d,
    stroke: "currentColor",
    strokeLinecap: "round",
    strokeLinejoin: "round",
  },
];

const pianoKeys = [
  line(
    "M2.5 12C2.5 8 2.5 6 3.7 4.7C5 3.5 7 3.5 11 3.5H13C17 3.5 19 3.5 20.3 4.7C21.5 6 21.5 8 21.5 12C21.5 16 21.5 18 20.3 19.3C19 20.5 17 20.5 13 20.5H11C7 20.5 5 20.5 3.7 19.3C2.5 18 2.5 16 2.5 12Z"
  ),
  line("M8.75 13V20.5M15.25 13V20.5"),
  [
    "path",
    { d: "M7.25 3.5H10.25V13H7.25Z", fill: "currentColor", key: "left" },
  ],
  [
    "path",
    { d: "M13.75 3.5H16.75V13H13.75Z", fill: "currentColor", key: "right" },
  ],
] as const satisfies IconSvgElement;

const computerKeyboard = [
  line(
    "M2.5 12C2.5 8.7 2.5 7.05 3.5 6C4.55 5 6.2 5 9.5 5H14.5C17.8 5 19.45 5 20.5 6C21.5 7.05 21.5 8.7 21.5 12C21.5 15.3 21.5 16.95 20.5 18C19.45 19 17.8 19 14.5 19H9.5C6.2 19 4.55 19 3.5 18C2.5 16.95 2.5 15.3 2.5 12Z"
  ),
  line("M7 10H7.01M12 10H12.01M17 10H17.01"),
  line("M8 14.5H16"),
] as const satisfies IconSvgElement;

export const AArrowDown = icon(AArrowDownIcon);
export const AArrowUp = icon(AArrowUpIcon);
export const AlignLeft = icon(TextAlignLeftIcon);
export const ArrowDown = icon(ArrowDown02Icon);
export const ArrowLeft = icon(ArrowLeft02Icon);
export const ArrowLeftRight = icon(ArrowLeftRightIcon);
export const ArrowRight = icon(ArrowRight02Icon);
export const ArrowUp = icon(ArrowUp02Icon);
export const ArrowUpDown = icon(ArrowUpDownIcon);
export const AudioLines = icon(AudioLinesIcon);
export const Calendar = icon(Calendar04Icon);
export const CalendarCheck = icon(CalendarCheckIcon);
export const CalendarDays = icon(Calendar03Icon);
export const CalendarPlus = icon(CalendarAdd01Icon);
export const CalendarSearch = icon(CalendarSearchIcon);
export const CalendarSync = icon(CalendarSyncIcon);
export const CalendarUser = icon(CalendarUserIcon);
export const Camera = icon(Camera01Icon);
export const ChainLink = icon(Link02Icon);
export const Check = icon(Tick02Icon);
export const ChevronDown = icon(ArrowDown01Icon);
export const ChevronLeft = icon(ArrowLeft01Icon);
export const ChevronRight = icon(ArrowRight01Icon);
export const ChevronsUpDown = icon(UnfoldMoreIcon);
export const CircleAlert = icon(AlertCircleIcon);
export const CircleCheck = icon(CheckmarkCircle02Icon);
export const CircleDot = icon(CircleDotIcon);
export const CircleHelp = icon(HelpCircleIcon);
export const CircleMinus = icon(MinusSignCircleIcon);
export const CircleX = icon(CancelCircleIcon);
export const Clapperboard = icon(ClapperboardIcon);
export const Clock = icon(Clock01Icon);
export const Columns = icon(Layout3ColumnIcon);
export const Computer = icon(ComputerIcon);
export const Copy = icon(Copy01Icon);
export const CopyPlus = icon(CopyPlusIcon);
export const Drum = icon(DrumIcon);
export const Ellipsis = icon(MoreHorizontalIcon);
export const ExternalLink = icon(LinkSquare02Icon);
export const Eye = icon(ViewIcon);
export const EyeOff = icon(ViewOffSlashIcon);
export const File = icon(File02Icon);
export const FileInput = icon(FileImportIcon);
export const FileMusic = icon(FileMusicIcon);
export const FileText = icon(File01Icon);
export const Files = icon(Files01Icon);
export const GripVertical = icon(DragDropVerticalIcon);
export const Guitar = icon(GuitarIcon);
export const Headphones = icon(HeadphonesIcon);
export const History = icon(HistoryIcon);
export const Image = icon(Image01Icon);
export const Info = icon(InformationCircleIcon);
export const Key = icon(Key01Icon);
export const Laptop = icon(LaptopIcon);
export const LayoutGrid = icon(DashboardSquare01Icon);
export const ListMusic = icon(ListMusicIcon);
export const ListPlus = icon(ListPlusIcon);
export const Live = icon(LiveStreaming02Icon);
export const LogOut = icon(Logout01Icon);
export const Mail = icon(Mail01Icon);
export const Maximize = icon(FullScreenIcon);
export const Menu = icon(Menu01Icon);
export const MessagePen = icon(BubbleChatEditIcon);
export const Metronome = icon(MetronomeIcon);
export const MicVocal = icon(MicVocalIcon);
export const Minus = icon(MinusSignIcon);
export const Moon = icon(Moon02Icon);
export const Music = icon(MusicNote03Icon);
export const MusicNote = icon(Music01Icon);
export const NotebookPen = icon(NotebookPenIcon);
export const NotebookText = icon(NotebookTextIcon);
export const PanelLeft = icon(SidebarLeftIcon);
export const PanelLeftClose = icon(PanelLeftOpenIcon);
export const PanelLeftOpen = icon(PanelLeftCloseIcon);
export const Paperclip = icon(PaperclipIcon);
export const Pause = icon(PauseIcon);
export const Pencil = icon(PencilEdit01Icon);
export const Play = icon(PlayIcon);
export const Plus = icon(PlusSignIcon);
export const Printer = icon(PrinterIcon);
export const RefreshCw = icon(RefreshCwIcon);
export const Repeat = icon(RepeatIcon);
export const Search = icon(Search01Icon);
export const ShieldUser = icon(ShieldUserIcon);
export const SkipBack = icon(Undo02Icon);
export const SkipForward = icon(Redo02Icon);
export const SlidersHorizontal = icon(PreferenceHorizontalIcon);
export const Sparkles = icon(SparklesIcon);
export const Speaker = icon(Speaker01Icon);
export const Sun = icon(Sun01Icon);
export const Trash = icon(Delete02Icon);
export const TriangleAlert = icon(Alert02Icon);
export const Type = icon(TextIcon);
export const Undo = icon(ArrowTurnBackwardIcon);
export const User = icon(UserIcon);
export const UserPlus = icon(UserPlusIcon);
export const UserSwitch = icon(UserSwitchIcon);
export const UserX = icon(UserRemove01Icon);
export const Users = icon(UsersIcon);
export const Video = icon(CameraVideoIcon);
export const WifiOff = icon(WifiDisconnected01Icon);
export const X = icon(Cancel01Icon);
export const ComputerKeyboard = icon(computerKeyboard);
export const PianoKeys = icon(pianoKeys);
export const ArrowUpRight = icon(ArrowUpRight01Icon);
export const Coffee = icon(Coffee01Icon);
export const HandPrayer = icon(HandPrayerIcon);
export const Loader = icon(Loading03Icon);
export const Lock = icon(SquareLock02Icon);
