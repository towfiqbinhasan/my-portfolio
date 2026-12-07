// Icons referenced by name from data/*.json (JSON can't hold React components).
// Add an entry here when the admin editor starts using a new icon name.
import type { IconType } from "react-icons";
import {
  FiBox,
  FiDatabase,
  FiEdit3,
  FiHeadphones,
  FiMail,
  FiMonitor,
  FiSmartphone,
  FiSpeaker,
  FiVideo,
} from "react-icons/fi";
import { FaFacebook, FaGithub, FaLinkedin, FaWhatsapp } from "react-icons/fa";
import {
  LuBrainCircuit,
  LuChartColumn,
  LuCloud,
  LuCode,
  LuDatabase,
  LuGraduationCap,
  LuNetwork,
  LuUserSearch,
} from "react-icons/lu";
import { MdKeyboard } from "react-icons/md";
import {
  SiAutocad,
  SiCodeblocks,
  SiCplusplus,
  SiDocker,
  SiGithub,
  SiGooglecolab,
  SiJavascript,
  SiLaravel,
  SiMysql,
  SiNextdotjs,
  SiNotepadplusplus,
  SiOpenjdk,
  SiOverleaf,
  SiPycharm,
  SiPython,
  SiReact,
  SiRstudioide,
} from "react-icons/si";
import {
  TbBrandAdobe,
  TbBrandAdobePremiere,
  TbBrandCSharp,
  TbBrandOffice,
  TbBrandVisualStudio,
  TbBrandVscode,
} from "react-icons/tb";

export const iconMap: Record<string, IconType> = {
  FaFacebook,
  FaGithub,
  FaLinkedin,
  FaWhatsapp,
  FiMail,
  LuBrainCircuit,
  LuChartColumn,
  LuCloud,
  LuCode,
  LuDatabase,
  LuGraduationCap,
  LuNetwork,
  LuUserSearch,
  FiDatabase,
  FiEdit3,
  FiHeadphones,
  FiMonitor,
  FiSmartphone,
  FiSpeaker,
  FiVideo,
  MdKeyboard,
  SiAutocad,
  SiCodeblocks,
  SiCplusplus,
  SiDocker,
  SiGithub,
  SiGooglecolab,
  SiJavascript,
  SiLaravel,
  SiMysql,
  SiNextdotjs,
  SiNotepadplusplus,
  SiOpenjdk,
  SiOverleaf,
  SiPycharm,
  SiPython,
  SiReact,
  SiRstudioide,
  TbBrandAdobe,
  TbBrandAdobePremiere,
  TbBrandCSharp,
  TbBrandOffice,
  TbBrandVisualStudio,
  TbBrandVscode,
};

/** Unknown or missing names fall back to a neutral box icon. */
export function getIcon(name: string | undefined): IconType {
  return (name && iconMap[name]) || FiBox;
}
