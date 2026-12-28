/** The tabs of Profile and Settings. Full review draws its own, with counts. */
import React from "react";
import { Tab, TabList } from "@fluentui/react-components";
import { placeOf, type TaskPaneDestination } from "../routes";

export interface PlaceTabsProps {
  page: TaskPaneDestination;
  onNavigate: (destination: TaskPaneDestination) => void;
}

export default function PlaceTabs({ page, onNavigate }: PlaceTabsProps): React.ReactNode {
  const place = placeOf(page);
  if (place.key === "full-review" || place.routes.length < 2) return null;
  return (
    <TabList
      size="small"
      selectedValue={page}
      onTabSelect={(_event, data) => {
        const next = place.routes.find(({ key }) => key === data.value);
        if (next !== undefined) onNavigate(next.key);
      }}
      aria-label={place.label}
    >
      {place.routes.map(({ key, label }) => (
        <Tab key={key} value={key}>
          {label}
        </Tab>
      ))}
    </TabList>
  );
}
