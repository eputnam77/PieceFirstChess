import {
  Bot,
  ChevronDown,
  Cpu,
  FolderOpen,
  Moon,
  RotateCcw,
  Settings,
  Sun,
} from "lucide-react";
import { useState, useRef, useEffect } from "react";

import { Button } from "@/components/ui/button";

// ── Simple dropdown component ─────────────────────────────────────────────
/**
 *
 */
export const Dropdown = ({
  label,
  icon: Icon,
  options,
  value,
  onChange,
  disabled = false,
  isLabelHiddenOnPhones = false,
}) => {
  const [open, setOpen] = useState(false);
  const reference = useRef(null);

  useEffect(() => {
    /**
     *
     */
    const handle = (e) => {
      if (reference.current && !reference.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, []);

  const selected = options.find((o) => o.value === value);

  return (
    <div ref={reference} className="relative">
      <button
        onClick={() => !disabled && setOpen((o) => !o)}
        disabled={disabled}
        title={disabled ? "Cannot change sides during a game" : undefined}
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-secondary border border-border text-xs font-medium transition-colors ${
          disabled
            ? "opacity-50 cursor-not-allowed"
            : "hover:bg-secondary/80 cursor-pointer"
        }`}
      >
        {Icon && (
          <Icon
            className={`h-3.5 w-3.5 text-muted-foreground ${isLabelHiddenOnPhones ? "max-[820px]:hidden" : ""}`}
          />
        )}
        <span
          className={`text-foreground ${isLabelHiddenOnPhones ? "max-[820px]:sr-only" : ""}`}
        >
          {label}:
        </span>
        <span className="text-primary font-semibold">
          {selected?.label || value}
        </span>
        {!disabled && (
          <ChevronDown
            className={`h-3 w-3 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
          />
        )}
      </button>

      {open && !disabled && (
        <div className="absolute top-full left-0 mt-1 z-50 bg-card border border-border rounded-md shadow-xl min-w-[160px] py-1 overflow-hidden">
          {options.map((opt) => (
            <button
              key={opt.value}
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-secondary transition-colors text-left ${
                opt.value === value
                  ? "text-primary bg-primary/5"
                  : "text-foreground"
              }`}
            >
              {opt.icon && <opt.icon className="h-3.5 w-3.5" />}
              <span>{opt.label}</span>
              {opt.desc && (
                <span className="text-muted-foreground ml-auto">
                  {opt.desc}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const OPPONENT_OPTIONS = [
  { value: "engine", label: "Stockfish", icon: Cpu, desc: "strongest" },
  { value: "ai", label: "Classic", icon: Bot, desc: "simpler engine" },
];

const DIFFICULTY_OPTIONS = [
  { value: "easy", label: "Easy" },
  { value: "medium", label: "Medium" },
  { value: "hard", label: "Hard" },
];

/** The top bar: who you play, and the three things you can open. */
const ControlBar = ({
  onNewGame,
  onOpenSettings,
  onOpenSavedGames,
  opponent,
  onOpponentChange,
  difficulty,
  onDifficultyChange,
  isDarkMode,
  onToggleDarkMode,
}) => (
  <div className="flex items-center justify-between px-2 py-1.5 border-b border-border bg-card gap-x-2 gap-y-1 flex-wrap min-[820px]:px-4 min-[820px]:py-2 min-[820px]:gap-2">
    <span className="text-base font-bold tracking-tight text-primary">
      ♟ PieceFirst Chess
    </span>

    <div className="order-last flex w-full items-center gap-1.5 flex-wrap min-[820px]:order-none min-[820px]:w-auto min-[820px]:gap-2">
      <Dropdown
        label="Opponent"
        isLabelHiddenOnPhones
        icon={opponent === "ai" ? Bot : Cpu}
        options={OPPONENT_OPTIONS}
        value={opponent}
        onChange={onOpponentChange}
      />
      <Dropdown
        label="Difficulty"
        isLabelHiddenOnPhones
        options={DIFFICULTY_OPTIONS}
        value={difficulty}
        onChange={onDifficultyChange}
      />

      <div className="hidden w-px h-4 bg-border mx-1 min-[820px]:block" />

      <Button size="sm" onClick={onNewGame}>
        <RotateCcw className="h-4 w-4" />
        New Game
      </Button>
      <Button variant="ghost" size="sm" onClick={onOpenSavedGames}>
        <FolderOpen className="h-4 w-4" />
        <span className="max-[820px]:sr-only">Games</span>
      </Button>
    </div>

    <div className="flex items-center gap-1 shrink-0">
      <Button
        variant="ghost"
        size="icon"
        onClick={onToggleDarkMode}
        title={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
      >
        {isDarkMode ? (
          <Sun className="h-4 w-4" />
        ) : (
          <Moon className="h-4 w-4" />
        )}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        onClick={onOpenSettings}
        title="Settings"
      >
        <Settings className="h-4 w-4" />
      </Button>
    </div>
  </div>
);

export default ControlBar;
