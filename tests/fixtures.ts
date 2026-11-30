/** Export synthétique (aucune donnée réelle). */
/**
 * Export XML d'emploi du temps MBN (EMP-Kosmos) synthétique, même structure que le vrai.
 * Semaine 0 = lundi 31/08/2026 ; « weeks » : 46 semaines.
 */
export function exportKosmos(): string {
  const toutes = '0' + '1'.repeat(6) + '00' + '1'.repeat(37) // vacances de la Toussaint : semaines 7 et 8
  const semA = toutes.split('').map((c, i) => (c === '1' && i % 2 === 1 ? '1' : '0')).join('')
  const cours = (id: number, jour: number, debut: number, nb: number, matiere: number, prof: number, opts: { classes?: number[]; groupes?: number[]; weeks?: string; annul?: number[] } = {}) => `
    <course id="${id}" day="${jour}" numberOfSlots="${nb}" startSlot="${debut}" weeks="${opts.weeks ?? toutes}">
      <classes>${(opts.classes ?? []).map((c) => `<class id="${c}"/>`).join('')}</classes>
      <classroom id="1"/>
      <groups>${(opts.groupes ?? []).map((g) => `<group id="${g}"/>`).join('')}</groups>
      <subject id="${matiere}"/>
      <teachers><teacher id="${prof}"/></teachers>
      <cancellations>${(opts.annul ?? []).map((w, i) => `<cancellation id="${id * 10 + i}" week="${w}" reason="Enseignant absent"/>`).join('')}</cancellations>
    </course>`
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <!-- ETABLISSEMENT_LIBELLE : Collège Test -->
    <!-- ETABLISSEMENT_UAI : 0670001A -->
<scheduleExport software="EMP-Kosmos" version="9" exportDate="2026-11-30" xmlns="http://www.kosmos.fr/emp">
  <schools><school id="1" projectId="1" firstDayOfWeek="monday" timeZone="Europe/Paris">
    <schoolYear startDate="2026-09-01" endDate="2027-07-12">
      <periods><period id="1" label="Année scolaire" startDate="2026-09-01" endDate="2027-07-12"/><period id="3" label="Semestre 1" startDate="2026-09-01" endDate="2027-01-23"/></periods>
      <holidays>
        <holiday label="Vacances de la Toussaint" startDate="2026-10-17" endDate="2026-11-01"/>
        <holiday label="11 novembre" startDate="2026-11-11" endDate="2026-11-11"/>
      </holidays>
    </schoolYear>
    <slots numberSlotsByDay="4" slotDuration="30">
      <slot id="17" start="08:05:00" end="08:30:00"/><slot id="18" start="08:30:00" end="08:55:00"/>
      <slot id="19" start="09:00:00" end="09:30:00"/><slot id="20" start="09:30:00" end="09:55:00"/>
    </slots>
    <days><day id="1" start="17" end="20"/></days>
    <subjects><subject id="1" label="MATHEMATIQUES"/><subject id="2" label="ALLEMAND LV2"/><subject id="3" label="Heure de Vie de Classe"/></subjects>
    <teachers>
      <teacher id="10" lastname="MARTIN" firstname="paul"><absences/></teacher>
      <teacher id="11" lastname="DURAND" firstname="Anne-Sophie"><absences/></teacher>
      <teacher id="12" lastname="SANSCOURS" firstname="Zoé"><absences/></teacher>
    </teachers>
    <classes><class id="1" label="6E1"/><class id="2" label="6E2"/></classes>
    <groups><group id="5" label="6ALLLV2"/></groups>
    <classrooms><classroom id="1" label="104"/></classrooms>
    <students>
      <student id="100" lastname="Müller" firstname="Léa" dateofbirth="2014-05-14"><groups><group id="5"/></groups><class id="1"/><adjustments/></student>
      <student id="101" lastname="Benoît" firstname="Zoé" dateofbirth="2014-02-01"><groups/><class id="1"/>
        <adjustments><adjustment id="1" startWeek="1" endWeek="46"><unattendedCourses><course id="1"/></unattendedCourses><addedCourses/></adjustment></adjustments></student>
      <student id="102" lastname="Petit" firstname="Hugo" dateofbirth="2014-07-09"><groups><group id="5"/></groups><class id="2"/><adjustments/></student>
      <student id="103" lastname="Seul" firstname="Edt" dateofbirth="2014-01-01"><groups/><class id="2"/><adjustments/></student>
    </students>
    <courses>
      ${cours(1, 2, 17, 2, 1, 10, { classes: [1], annul: [14] })}
      ${cours(2, 2, 19, 2, 2, 11, { groupes: [5] })}
      ${cours(3, 3, 17, 2, 3, 11, { classes: [2], weeks: semA })}
    </courses>
    <exceptionalSessions>
      <exceptionalSession id="7" date="2026-12-01" numberOfSlots="2" startSlot="17" reason="Remplacement courte durée">
        <classes><class id="1"/></classes><classroom id="1"/><groups/><subject id="1"/><teachers><teacher id="11"/></teachers>
      </exceptionalSession>
    </exceptionalSessions>
  </school></schools>
</scheduleExport>`
}
