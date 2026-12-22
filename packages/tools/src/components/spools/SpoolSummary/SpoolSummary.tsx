import React from "react";
import { ClampedText } from "../../ClampedText";
import { SpoolDrawing } from "../SpoolDrawing";
import { spoolSummaryStyles as styles } from "./SpoolSummary.styles";

type SpoolSummaryProps = {
  name: string;
  description: string;
  colorHex?: string;
  currentWeight: number;
  initialWeight: number;
};

/** The spool a dialog is about: its drawing, name and one line about the weight. */
export const SpoolSummary: React.FC<SpoolSummaryProps> = ({ name, description, ...drawing }) => (
  <div className={styles.root}>
    <SpoolDrawing {...drawing} className={styles.drawing} />
    <div className={styles.body}>
      <ClampedText className={styles.name}>{name}</ClampedText>
      <span className={styles.description}>{description}</span>
    </div>
  </div>
);

export default SpoolSummary;
