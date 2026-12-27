/** A button drawn as an icon. Its spoken name is also its tooltip, by mouse and by keyboard. */
import React from "react";
import { Button, Tooltip, type ButtonProps } from "@fluentui/react-components";

export type IconButtonProps = Omit<ButtonProps, "children" | "title" | "aria-label"> & {
  readonly name: string;
  readonly icon: React.ReactElement;
};

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { name, ...rest },
  ref,
) {
  return (
    <Tooltip content={name} relationship="label">
      {/* Fluent types a button's ref for its link form too. */}
      <Button
        appearance="subtle"
        aria-label={name}
        {...(rest as ButtonProps)}
        ref={ref as React.Ref<never>}
      />
    </Tooltip>
  );
});
