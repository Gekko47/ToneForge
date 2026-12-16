import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import SelectedTextStyle from "../../../../../src/taskpane/components/semantic/SelectedTextStyle";
import {
  createEmptySemanticStyleProfile,
  type SemanticStyleProfile,
} from "../../../../../src/core/domain/SemanticStyleProfile";
import { renderWithFluent } from "../../../../helpers/fluentV9";

function semantic(): SemanticStyleProfile {
  const base = createEmptySemanticStyleProfile();
  return {
    ...base,
    tone: { primary: "persuasive", secondary: [], description: "" },
    voice: { ...base.voice, person: "first" },
    register: { primary: "legal-technical", description: "" },
    formality: { score: 90, label: "" },
  };
}

describe("SelectedTextStyle", () => {
  it("labels the summary's register with the register, not the formality score", () => {
    renderWithFluent(
      <SelectedTextStyle semantic={semantic()} onClear={vi.fn()} onImport={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Voice and tone/ }));

    expect(
      screen.getByText("Persuasive tone, First voice, Legal Technical register"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Highly formal register/)).toBeNull();
    expect(screen.getByLabelText("Register")).toHaveValue("Legal Technical");
  });
});
