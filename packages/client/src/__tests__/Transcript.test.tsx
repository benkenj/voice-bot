import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { Transcript } from "../components/Transcript";
import type { ChatMessage } from "../hooks/useSession";

beforeEach(() => {
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
});

describe("Transcript", () => {
  it("renders waiting message when messages array is empty", () => {
    render(<Transcript messages={[]} />);
    expect(screen.getByText("Waiting for conversation...")).toBeInTheDocument();
  });

  it("renders user messages aligned right with blue background", () => {
    const messages: ChatMessage[] = [
      { role: "user", text: "Hello there", isStreaming: false },
    ];
    render(<Transcript messages={messages} />);

    const text = screen.getByText("Hello there");
    expect(text).toBeInTheDocument();

    const bubble = text.closest("div[class*='bg-blue-600']");
    expect(bubble).not.toBeNull();

    const row = bubble!.parentElement;
    expect(row?.className).toContain("justify-end");
  });

  it("renders tutor messages aligned left with zinc background", () => {
    const messages: ChatMessage[] = [
      { role: "tutor", text: "Welcome!", isStreaming: false },
    ];
    render(<Transcript messages={messages} />);

    const text = screen.getByText("Welcome!");
    expect(text).toBeInTheDocument();

    const bubble = text.closest("div[class*='bg-zinc-800']");
    expect(bubble).not.toBeNull();

    const row = bubble!.parentElement;
    expect(row?.className).toContain("justify-start");
  });

  it("shows blinking cursor for streaming messages", () => {
    const messages: ChatMessage[] = [
      { role: "tutor", text: "Typing...", isStreaming: true },
    ];
    const { container } = render(<Transcript messages={messages} />);

    const cursor = container.querySelector("span.animate-pulse");
    expect(cursor).not.toBeNull();
  });

  it("does not show cursor for non-streaming messages", () => {
    const messages: ChatMessage[] = [
      { role: "tutor", text: "Done.", isStreaming: false },
    ];
    const { container } = render(<Transcript messages={messages} />);

    const cursor = container.querySelector("span.animate-pulse");
    expect(cursor).toBeNull();
  });

  it("renders multiple messages in order", () => {
    const messages: ChatMessage[] = [
      { role: "user", text: "First", isStreaming: false },
      { role: "tutor", text: "Second", isStreaming: false },
      { role: "user", text: "Third", isStreaming: false },
    ];
    render(<Transcript messages={messages} />);

    const items = screen.getAllByText(/First|Second|Third/);
    expect(items[0]).toHaveTextContent("First");
    expect(items[1]).toHaveTextContent("Second");
    expect(items[2]).toHaveTextContent("Third");
  });

  it("calls scrollIntoView when messages change", () => {
    const { rerender } = render(<Transcript messages={[]} />);

    const scrollSpy = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollSpy;

    const messages: ChatMessage[] = [
      { role: "user", text: "New message", isStreaming: false },
    ];
    rerender(<Transcript messages={messages} />);

    expect(scrollSpy).toHaveBeenCalledWith({ behavior: "smooth" });
  });
});
