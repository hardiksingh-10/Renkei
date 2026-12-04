export const createCursorStyle = (
  userID: string,
  bgColor: string,
  color: string,
  name: string,
  isFirstLine = false,
  hasSelection = false,
): string => `
  .cursor-${userID} {
    background-color: ${bgColor} !important;
    width: 2px !important;
  }
  .cursor-${userID}::before {
    content: "";
    position: absolute;
    ${isFirstLine ? "top: 25px;" : "top: 0px;"}
    left: 0px;
    width: 6px;
    height: 6px;
    background-color: ${bgColor};
    transform: translateY(-100%);
    z-index: 100;
  }
  .cursor-${userID}::after {
    content: "${name.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}";
    background-color: ${bgColor};
    color: ${color};
    font-family: var(--font-geist-sans), "JetBrains Mono", sans-serif;
    position: absolute;
    font-weight: 600;
    ${isFirstLine ? "top: 19px;" : "top: -19px;"}
    height: 19px;
    line-height: 19px;
    font-size: 11px;
    padding: 0 6px;
    ${isFirstLine ? "border-radius: 0px 4px 4px 4px;" : "border-radius: 4px 4px 4px 0px;"}
    white-space: nowrap;
    pointer-events: none;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
    z-index: 100;
  }
  .cursor-${userID}-selection {
    background-color: ${bgColor};
    opacity: 0.4;
    min-width: 4px;
  }`;
