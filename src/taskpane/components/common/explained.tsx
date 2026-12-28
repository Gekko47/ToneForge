/**
 * A field's label with its explanation behind an information button (UX-W3).
 *
 * Only for what a reader could do without. What a control will do, why it is unavailable
 * and where text is sent stay in view.
 */
import React from "react";
import {
  InfoLabel,
  makeStyles,
  type FieldProps,
  type LabelProps,
} from "@fluentui/react-components";

const useStyles = makeStyles({
  // As large a target as every other control, without moving the lines apart.
  button: {
    minWidth: "32px",
    minHeight: "32px",
    marginTop: "-6px",
    marginBottom: "-6px",
  },
});

function ExplainedLabel({ info, ...props }: LabelProps & { info: string }): React.ReactNode {
  const { button } = useStyles();
  return (
    <InfoLabel
      {...props}
      info={info}
      // Below, so the label stays readable while it is open.
      infoButton={{ className: button, popover: { positioning: "below" } }}
    />
  );
}

export function explained(
  label: string,
  info: string | undefined,
): NonNullable<FieldProps["label"]> {
  if (info === undefined) return label;
  return {
    children: (_: unknown, props: LabelProps) => (
      <ExplainedLabel {...props} info={info}>
        {label}
      </ExplainedLabel>
    ),
  };
}
