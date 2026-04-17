export interface ValidationError {
  field: string;
  message: string;
}

export function validateSms(smsText: string): ValidationError[] {
  const errors: ValidationError[] = [];

  if (smsText.length >= 500) {
    errors.push({
      field: "smsText",
      message: `SMS must be under 500 characters (currently ${smsText.length}).`,
    });
  }

  const questionMarks = (smsText.match(/\?/g) ?? []).length;
  if (questionMarks > 1) {
    errors.push({
      field: "smsText",
      message: `SMS may contain at most 1 question mark (found ${questionMarks}).`,
    });
  }

  if (!smsText.includes("{{landing_url}}")) {
    errors.push({
      field: "smsText",
      message: "SMS must include the {{landing_url}} placeholder.",
    });
  }

  return errors;
}

export function validateLanding(html: string): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!html.includes("<!doctype html>") && !html.includes("<!DOCTYPE html>") && !html.includes("<html")) {
    errors.push({
      field: "landingHtml",
      message: "Landing HTML is missing a valid document structure.",
    });
  }

  const unreplacedPlaceholders = html.match(/\{\{[a-zA-Z_]+\}\}/g);
  if (unreplacedPlaceholders && unreplacedPlaceholders.length > 0) {
    errors.push({
      field: "landingHtml",
      message: `Landing HTML still contains unreplaced placeholders: ${unreplacedPlaceholders.join(", ")}`,
    });
  }

  const requiredSections = ["hero", "sticky-bar", "mini-table", "faq"];
  for (const section of requiredSections) {
    if (!html.includes(section)) {
      errors.push({
        field: "landingHtml",
        message: `Landing HTML is missing expected section: ${section}`,
      });
    }
  }

  return errors;
}
