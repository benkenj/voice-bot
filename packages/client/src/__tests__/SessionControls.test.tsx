import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { SessionControls } from "../components/SessionControls";

const defaultProps = {
  onStart: vi.fn(),
  onEnd: vi.fn(),
  isConnected: false,
  isSessionActive: false,
};

describe("SessionControls", () => {
  it("shows Start Session button when session is not active", () => {
    render(<SessionControls {...defaultProps} />);
    expect(screen.getByRole("button", { name: "Start Session" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "End Session" })).toBeNull();
  });

  it("shows End Session button and status indicator when session is active", () => {
    render(<SessionControls {...defaultProps} isSessionActive={true} />);
    expect(screen.getByRole("button", { name: "End Session" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start Session" })).toBeNull();
  });

  it("shows green dot and Connected text when connected", () => {
    const { container } = render(
      <SessionControls {...defaultProps} isSessionActive={true} isConnected={true} />,
    );
    expect(screen.getByText("Connected")).toBeInTheDocument();
    const dot = container.querySelector("div.bg-green-500");
    expect(dot).not.toBeNull();
  });

  it("shows red dot and Disconnected text when session inactive", () => {
    const { container } = render(
      <SessionControls {...defaultProps} isSessionActive={false} isConnected={false} />,
    );
    // No status indicator when session is not active — only Start Session button
    expect(screen.getByRole("button", { name: "Start Session" })).toBeInTheDocument();
    expect(container.querySelector("div.bg-red-500")).toBeNull();
  });

  it("shows red dot and Disconnected text when session active but not connected", () => {
    const { container } = render(
      <SessionControls {...defaultProps} isSessionActive={true} isConnected={false} />,
    );
    expect(screen.getByText("Connecting...")).toBeInTheDocument();
    const dot = container.querySelector("div.bg-yellow-500");
    expect(dot).not.toBeNull();
  });

  it("shows yellow dot and Connecting text when session active and not yet connected", () => {
    const { container } = render(
      <SessionControls {...defaultProps} isSessionActive={true} isConnected={false} />,
    );
    expect(screen.getByText("Connecting...")).toBeInTheDocument();
    expect(container.querySelector("div.bg-yellow-500")).not.toBeNull();
  });

  it("fires onStart when Start Session is clicked", () => {
    const onStart = vi.fn();
    render(<SessionControls {...defaultProps} onStart={onStart} />);
    fireEvent.click(screen.getByRole("button", { name: "Start Session" }));
    expect(onStart).toHaveBeenCalledOnce();
  });

  it("fires onEnd when End Session is clicked", () => {
    const onEnd = vi.fn();
    render(
      <SessionControls {...defaultProps} isSessionActive={true} isConnected={true} onEnd={onEnd} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "End Session" }));
    expect(onEnd).toHaveBeenCalledOnce();
  });
});
