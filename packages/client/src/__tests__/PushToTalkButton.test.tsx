import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi, beforeAll } from "vitest";
import { PushToTalkButton } from "../components/PushToTalkButton";
import type { PTTState } from "../components/PushToTalkButton";

beforeAll(() => {
  const mockOscillator = {
    frequency: { value: 0 },
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  };
  const mockGain = {
    gain: {
      value: 0,
      exponentialRampToValueAtTime: vi.fn(),
    },
    connect: vi.fn(),
  };
  const mockAudioContext = {
    createOscillator: vi.fn(() => mockOscillator),
    createGain: vi.fn(() => mockGain),
    destination: {},
    currentTime: 0,
    close: vi.fn().mockResolvedValue(undefined),
  };

  vi.stubGlobal("AudioContext", vi.fn(() => mockAudioContext));
});

const defaultProps = {
  onPressStart: vi.fn(),
  onPressEnd: vi.fn(),
  state: "idle" as PTTState,
};

function getButton() {
  return screen.getByRole("button");
}

describe("PushToTalkButton", () => {
  it("renders Hold to talk label in idle state", () => {
    render(<PushToTalkButton {...defaultProps} state="idle" />);
    expect(screen.getByText("Hold to talk")).toBeInTheDocument();
  });

  it("shows Recording... label in recording state", () => {
    render(<PushToTalkButton {...defaultProps} state="recording" />);
    expect(screen.getByText("Recording...")).toBeInTheDocument();
  });

  it("shows Thinking... label in processing state", () => {
    render(<PushToTalkButton {...defaultProps} state="processing" />);
    expect(screen.getByText("Thinking...")).toBeInTheDocument();
  });

  it("shows Speaking... label in speaking state", () => {
    render(<PushToTalkButton {...defaultProps} state="speaking" />);
    expect(screen.getByText("Speaking...")).toBeInTheDocument();
  });

  it("button is disabled during speaking state", () => {
    render(<PushToTalkButton {...defaultProps} state="speaking" />);
    expect(getButton()).toBeDisabled();
  });

  it("button is disabled during processing state", () => {
    render(<PushToTalkButton {...defaultProps} state="processing" />);
    expect(getButton()).toBeDisabled();
  });

  it("button is disabled when disabled prop is true", () => {
    render(<PushToTalkButton {...defaultProps} state="idle" disabled={true} />);
    expect(getButton()).toBeDisabled();
  });

  it("fires onPressStart on pointerDown when idle", () => {
    const onPressStart = vi.fn();
    render(<PushToTalkButton {...defaultProps} onPressStart={onPressStart} state="idle" />);
    fireEvent.pointerDown(getButton());
    expect(onPressStart).toHaveBeenCalledOnce();
  });

  it("fires onPressEnd on pointerUp when recording", () => {
    const onPressEnd = vi.fn();
    render(<PushToTalkButton {...defaultProps} onPressEnd={onPressEnd} state="recording" />);
    fireEvent.pointerUp(getButton());
    expect(onPressEnd).toHaveBeenCalledOnce();
  });

  it("does not fire onPressStart when disabled", () => {
    const onPressStart = vi.fn();
    render(
      <PushToTalkButton {...defaultProps} onPressStart={onPressStart} state="idle" disabled={true} />,
    );
    fireEvent.pointerDown(getButton());
    expect(onPressStart).not.toHaveBeenCalled();
  });

  it("fires onPressStart on spacebar keydown", () => {
    const onPressStart = vi.fn();
    render(<PushToTalkButton {...defaultProps} onPressStart={onPressStart} state="idle" />);
    fireEvent.keyDown(window, { code: "Space", repeat: false });
    expect(onPressStart).toHaveBeenCalledOnce();
  });

  it("fires onPressEnd on spacebar keyup when recording", () => {
    const onPressEnd = vi.fn();
    render(<PushToTalkButton {...defaultProps} onPressEnd={onPressEnd} state="recording" />);
    fireEvent.keyUp(window, { code: "Space" });
    expect(onPressEnd).toHaveBeenCalledOnce();
  });

  it("ignores repeated spacebar keydown events", () => {
    const onPressStart = vi.fn();
    render(<PushToTalkButton {...defaultProps} onPressStart={onPressStart} state="idle" />);
    fireEvent.keyDown(window, { code: "Space", repeat: true });
    expect(onPressStart).not.toHaveBeenCalled();
  });

  it("ignores non-space key events", () => {
    const onPressStart = vi.fn();
    const onPressEnd = vi.fn();
    render(
      <PushToTalkButton
        {...defaultProps}
        onPressStart={onPressStart}
        onPressEnd={onPressEnd}
        state="idle"
      />,
    );
    fireEvent.keyDown(window, { code: "Enter", repeat: false });
    fireEvent.keyUp(window, { code: "Enter" });
    expect(onPressStart).not.toHaveBeenCalled();
    expect(onPressEnd).not.toHaveBeenCalled();
  });
});
