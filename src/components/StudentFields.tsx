import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { buildFullName, cleanInitial, yearLevel } from "@/lib/name";

export type StudentFieldValues = {
  lastName: string;
  firstName: string;
  mi: string;
  grade: string;
  section: string;
  adviser: string;
};

export const emptyStudentFields: StudentFieldValues = {
  lastName: "",
  firstName: "",
  mi: "",
  grade: "",
  section: "",
  adviser: "",
};

/** Required fields still empty, in form order (for "Still needed: …"). */
export function missingStudentFields(v: StudentFieldValues): string[] {
  return [
    !v.lastName.trim() && "last name",
    !v.firstName.trim() && "first name",
    !v.grade && "year level",
    !v.section.trim() && "department - section",
    !v.adviser.trim() && "adviser",
  ].filter(Boolean) as string[];
}

export const studentPreviewName = (v: StudentFieldValues) =>
  buildFullName(v.lastName, v.firstName, v.mi);

/** Name and class fields, shared by student self-registration and staff walk-in. */
export default function StudentFields({
  value,
  onChange,
  idPrefix = "",
  whose = "Your",
}: {
  value: StudentFieldValues;
  onChange: (v: StudentFieldValues) => void;
  idPrefix?: string;
  /** Heading prefix: "Your" for the student, "Student's" when staff fill it in. */
  whose?: string;
}) {
  const set = (k: keyof StudentFieldValues, v: string) =>
    onChange({ ...value, [k]: v });
  return (
    <>
        <fieldset className="flex flex-col gap-4">
          <legend className="sr-only">{whose} name</legend>
          <p aria-hidden className="-mb-1 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {whose} name
          </p>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${idPrefix}lastName`}>Last name *</Label>
            <Input
              id={`${idPrefix}lastName`}
              autoComplete="family-name"
              autoCapitalize="words"
              maxLength={50}
              value={value.lastName}
              onChange={(e) => set("lastName", e.target.value)}
              placeholder="Dela Cruz"
              required
            />
          </div>
          {/* First name and the one-letter initial share a row. */}
          <div className="grid grid-cols-[1fr_5.5rem] gap-3">
            <div className="flex min-w-0 flex-col gap-2">
              <Label htmlFor={`${idPrefix}firstName`}>First name *</Label>
              <Input
                id={`${idPrefix}firstName`}
                autoComplete="given-name"
                autoCapitalize="words"
                maxLength={50}
                value={value.firstName}
                onChange={(e) => set("firstName", e.target.value)}
                placeholder="Juan"
                required
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${idPrefix}mi`}>M.I.</Label>
              <Input
                id={`${idPrefix}mi`}
                autoComplete="additional-name"
                autoCapitalize="characters"
                maxLength={1}
                value={value.mi}
                onChange={(e) => set("mi", cleanInitial(e.target.value))}
                placeholder="D"
                aria-describedby={`${idPrefix}mi-hint`}
                className="text-center uppercase"
              />
            </div>
          </div>
          <p id={`${idPrefix}mi-hint`} className="-mt-2 text-xs text-muted-foreground">
            Middle initial is optional.
          </p>
        </fieldset>

        <fieldset className="flex flex-col gap-4 border-t pt-6">
          <legend className="sr-only">{whose} class</legend>
          <p aria-hidden className="-mb-1 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            {whose} class
          </p>
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${idPrefix}grade`}>Year Level *</Label>
            <NativeSelect id={`${idPrefix}grade`} value={value.grade} onChange={(e) => set("grade", e.target.value)} required>
              <option value="" disabled>
                Choose year level
              </option>
              {['1', '2', '3', '4', '5'].map((g) => (
                <option key={g} value={g}>
                  {yearLevel(g)}
                </option>
              ))}
            </NativeSelect>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor={`${idPrefix}section`}>Department - Section *</Label>
            <Input
              id={`${idPrefix}section`}
              autoComplete="off"
              autoCapitalize="characters"
              maxLength={50}
              value={value.section}
              onChange={(e) => set("section", e.target.value)}
              placeholder="IT-1A"
              required
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor={`${idPrefix}adviser`}>Adviser (complete name) *</Label>
            <Input
              id={`${idPrefix}adviser`}
              autoComplete="off"
              autoCapitalize="words"
              maxLength={80}
              value={value.adviser}
              onChange={(e) => set("adviser", e.target.value)}
              placeholder="Maria L. Santos"
              required
            />
          </div>
        </fieldset>
    </>
  );
}
