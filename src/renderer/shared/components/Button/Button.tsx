import React from "react";
import styles from "./Button.module.css";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "vector" | "secondary" | "ghost";
  size?: "sm" | "md";
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = "secondary",
  size = "sm",
  fullWidth = false,
  className = "",
  type = "button",
  children,
  ...rest
}) => {
  const variantClass =
    variant === "primary"
      ? styles.variantPrimary
      : variant === "vector"
      ? styles.variantVector
      : variant === "ghost"
      ? styles.variantGhost
      : styles.variantSecondary;

  const sizeClass = size === "md" ? styles.sizeMd : styles.sizeSm;
  const classes = [
    styles.btn,
    variantClass,
    sizeClass,
    fullWidth ? styles.fullWidth : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button type={type} className={classes} {...rest}>
      {children}
    </button>
  );
};
