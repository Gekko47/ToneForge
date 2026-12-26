import { REPORT, slip, type ToneSlip } from "../helpers/inventedTone";

/**
 * Kept back: run once on 2026-12-26 when the checks were finished, and never used to
 * change them. 24 of 38 slips found, and none of 25 correct passages reported.
 */
export const HELD_BACK_TONE_SLIPS: readonly ToneSlip[] = [
  slip(
    false,
    "advocacy",
    "# 5. The lift",
    "It is inconceivable that the installer did not hear the noise.",
  ),
  slip(true, "advocacy", "# 5. The lift", "The maintenance record is a disgrace."),
  slip(true, "advocacy", "# 5. The lift", "The landlord's theory is hopelessly confused."),
  slip(
    false,
    "advocacy",
    "# 5. The lift",
    "It cannot sensibly be argued that the brake was sound.",
  ),
  slip(false, "advocacy", "# 5. The lift", "The landlord turned a blind eye to the fault."),
  slip(
    true,
    "advocacy",
    "# 5. The lift",
    "Obviously, a lift that stops between floors is not safe.",
  ),
  slip(
    false,
    "advocacy",
    "# 5. The lift",
    "It is respectfully suggested that the claim be allowed.",
  ),
  slip(true, "advocacy", "# 5. The lift", "The Tribunal must therefore accept the lower figure."),
  slip(false, "advocacy", "# 5. The lift", "The installer's excuses do not bear scrutiny."),
  slip(false, "advocacy", "# 5. The lift", "The repair was a complete shambles."),
  slip(false, "opinionAsFact", ...REPORT, "# 5. The lift", "The brake was not adjusted properly."),
  slip(
    false,
    "opinionAsFact",
    ...REPORT,
    "# 5. The lift",
    "The lift dropped because the brake lining was worn.",
  ),
  slip(
    true,
    "opinionAsFact",
    ...REPORT,
    "# 5. The lift",
    "The annual service was inadequate for a lift of this age.",
  ),
  slip(
    true,
    "opinionAsFact",
    ...REPORT,
    "# 5. The lift",
    "The installer should have replaced the rope in 2019.",
  ),
  slip(
    false,
    "opinionAsFact",
    ...REPORT,
    "# 5. The lift",
    "Corrosion of the rope led to the fall.",
  ),
  slip(
    false,
    "opinionAsFact",
    ...REPORT,
    "# 5. The lift",
    "Six visits a year is the least that such a lift needs.",
  ),
  slip(
    true,
    "opinionAsFact",
    ...REPORT,
    "# 5. The lift",
    "The controller was unsuitable for a hospital.",
  ),
  slip(true, "opinionAsFact", ...REPORT, "# 5. The lift", "The quoted price was excessive."),
  slip(
    true,
    "sectionPurpose",
    "# 2. Factual background",
    "The lift was fitted in 1994. I consider that it was past its useful life by 2015.",
  ),
  slip(
    false,
    "sectionPurpose",
    "# 2. Chronology",
    "On 3 March the lift stopped. The response was inexcusably slow and poorly managed.",
  ),
  slip(
    true,
    "sectionPurpose",
    "# 2. Instructions",
    "I am asked to inspect the lift. In my opinion the brake was at fault.",
  ),
  slip(
    true,
    "sectionPurpose",
    "# 2. Evidence reviewed",
    "I have seen six service sheets. They were completed carelessly.",
  ),
  slip(
    false,
    "sectionPurpose",
    "# 2. Project history",
    "The rope was changed in 2011. The wrong rope was used.",
  ),
  slip(
    true,
    "parties",
    "# 4. The accounts",
    "The Landlord insists that the lift was serviced. The Tenant explains that it was not.",
    "The Tenant observes that the sheets are blank. The Landlord purports to rely on them.",
    "The Landlord alleges misuse. The Tenant clarifies the hours of use.",
  ),
  slip(
    true,
    "parties",
    "# 4. The accounts",
    "Dr Quill confirms the reading. Dr Quill identifies the fault. Dr Quill explains the test.",
    "Mr Bale asserts that the reading is wrong. Mr Bale claims that the meter was old. Mr Bale says that it was not checked.",
  ),
  slip(true, "legal", "# 6. Duties", "The Landlord was negligent in ignoring the noise."),
  slip(true, "legal", "# 6. Duties", "This was a breach of the lease."),
  slip(true, "legal", "# 6. Duties", "The Installer is liable for the injury."),
  slip(false, "legal", "# 6. Duties", "The Landlord contravened the 1998 Regulations."),
  slip(false, "legal", "# 6. Duties", "The exclusion clause does not protect the Installer."),
  slip(
    true,
    "certainty",
    "# 5. Cause",
    "It is likely that the worn rope tripped the safety gear.",
    "It is certain that the worn rope tripped the safety gear.",
  ),
  slip(
    true,
    "certainty",
    "# 5. Cause",
    "Water could have reached the controller through the roof hatch.",
    "I looked at the hatch on 9 May.",
    "Water probably reached the controller through the roof hatch.",
  ),
  slip(
    true,
    "neighbour",
    "# 5. The lift",
    "The car was raised to the top floor and lowered at normal speed. The trip was repeated ten times.",
    "Don't ask me why nobody spotted it! It's the sort of thing you'd pick up in five minutes flat.",
  ),
  slip(
    true,
    "neighbour",
    "# 5. The lift",
    "The rope seems to have been changed in 2011. It might have been a second-hand rope, though the sheet may be wrong.",
    "The rope was certainly second-hand. It was plainly worn, and it was undoubtedly the wrong size.",
  ),
  slip(
    true,
    "neighbour",
    "# 5. The lift",
    "I rode in the lift on 9 May. I heard a knock at the third floor and I noted it.",
    "The present author has examined many lifts of this kind and has seen the same knock before.",
  ),
  slip(
    true,
    "vagueLimit",
    "# 7. Limitations",
    "Certain areas might possibly not have been fully accessible at some times.",
  ),
  slip(true, "opinionWords", ...REPORT, "# 5. The lift", "I feel the rope was left too long."),
  slip(
    true,
    "factAsOpinion",
    ...REPORT,
    "# 5. The lift",
    "I consider that the rope was installed on 6 October 2011.",
  ),
];

export const HELD_BACK_TONE_CORRECT: readonly (readonly string[])[] = [
  [
    "# 1. Introduction",
    "I am a lift engineer and I have worked on hospital lifts since 1999.",
    "I am instructed by the Tenant. I have been asked three questions, which I set out below and answer in section 6.",
  ],
  [
    ...REPORT,
    "# 5. The lift",
    "The lift serves five floors. It has a single steel rope, 10 mm thick, and a drum brake.",
    "On 9 May I rode in the car and heard a knock at the third floor. I then looked at the brake with the cover off.",
    "In my opinion the brake lining was worn out. It was 1 mm thick, and the maker asks for at least 4 mm.",
  ],
  [
    ...REPORT,
    "# 5. The lift",
    "The service sheets record that the brake was adjusted in 2017. They do not mention the rope.",
  ],
  [
    ...REPORT,
    "# 5. The lift",
    "The Landlord told me that the lift was too slow for its tenants. I have not relied on this.",
  ],
  [
    ...REPORT,
    "# 5. The lift",
    "A worn lining takes longer to stop the car. The maker gives a stopping distance of 90 mm.",
  ],
  [
    ...REPORT,
    "# 5. The lift",
    "I measured the rope at ten points. It was thinner at the seventh point than at the others.",
  ],
  [
    "# 2. Chronology",
    "1994: the lift was installed.",
    "2011: the rope was changed by a firm that no longer trades.",
    "3 March 2020: the lift stopped between the second and third floors. Two people were inside for 40 minutes.",
  ],
  [
    "# 2. Background",
    "The building is a clinic. Patients use the lift because the stairs are narrow.",
    "The Landlord was responsible for servicing, and the Tenant was to report any fault.",
  ],
  [
    "# 2. Instructions",
    "I am asked to say whether the servicing was adequate and whether the fall could have been prevented.",
  ],
  [
    "# 2. Evidence considered",
    "I have considered the lease, six service sheets and a video. I refer to the video as Exhibit LQ-2.",
  ],
  [
    "# 4. The Landlord’s submissions",
    "The Tenant was careless. It obviously overloaded the car, and it is liable for the repair.",
  ],
  [
    "# 5. The lift",
    "The Tenant’s solicitors describe the servicing as “a farce”. I would not use that word, but four visits were missed.",
  ],
  ["# 5. The lift", "The fire exit was clearly signed and the notice was easy to read."],
  [
    "# 5. The lift",
    "Dr Quill argues that the rope was sound. I disagree, because three strands had parted.",
  ],
  [
    "# 5. The lift",
    "The car was dismantled in the course of the repair, and the old rope was cut up.",
  ],
  [
    "# 6. Duties",
    "I have been asked not to comment on the lease. Whether there was a breach is for the Tribunal.",
  ],
  [
    "# 6. Duties",
    "The repairing duty is in clause 5. The Tenant says that the Landlord failed in that duty.",
  ],
  [
    "# 4. The accounts",
    "The Landlord states that six visits were made. The Tenant states that there were two.",
    "The Landlord accepts that no sheet was signed. The Tenant accepts that it did not complain. The Landlord argues that this is enough. The Tenant argues that it is not.",
  ],
  [
    "# 5. Cause",
    "The knock may have come from the guide rail. The rail was probably bent when the building settled.",
  ],
  [
    "# 5. Cause",
    "The rope is likely to have been fitted in 2011. A new rope would last about ten years in normal use.",
  ],
  [
    "# 5. The lift",
    "I rode in the car on 9 May and again on 11 May. I took a sound recording on both days.",
    "The recordings were then compared. The knock appears in each of them at the same point.",
  ],
  [
    "# 5. The lift",
    "The tests were carried out in the morning, when the lift was quiet and the shaft was cool.",
    "The rope may stretch in warm weather. That might change the stopping point by a few millimetres.",
  ],
  [
    "# 7. Assumptions",
    "I have assumed that the video is complete. If part of it is missing, the time of 40 minutes may be wrong.",
  ],
  [
    "# 8. Conclusions",
    "The brake was worn out. The servicing was inadequate, and the fall could have been prevented.",
  ],
  [
    "# Declaration",
    "I understand that my duty is to help the Tribunal, and that this overrides any duty to those who instruct me.",
    "I have made clear which facts are within my own knowledge.",
  ],
];
