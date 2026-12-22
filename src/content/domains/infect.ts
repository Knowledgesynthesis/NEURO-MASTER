import type { CaseFile, Domain, Flashcard, Question, Source, Topic } from '../types';

/* Domain `infect`: bacterial and viral meningitis; encephalitis, infectious and autoimmune.
   Checked facts: /mnt/project-files/neuro-work/verified-infect.md */

const sources: Source[] = [
  { id: 'in-idsa2004', label: 'Tunkel AR et al. Practice guidelines for the management of bacterial meningitis (IDSA). Clin Infect Dis 2004;39:1267-84', year: 2004, url: 'https://doi.org/10.1086/425368', note: 'text read in full; tables are images and were not readable' },
  { id: 'in-nice2024', label: 'NICE NG240: Meningitis (bacterial) and meningococcal disease: recognition, diagnosis and management (March 2024)', year: 2024, url: 'https://www.nice.org.uk/guidance/ng240/chapter/Recommendations' },
  { id: 'in-escmid2016', label: 'van de Beek D et al. ESCMID guideline: diagnosis and treatment of acute bacterial meningitis. Clin Microbiol Infect 2016;22 Suppl 3:S37-62', year: 2016, url: 'https://doi.org/10.1016/j.cmi.2016.01.007', note: 'full text refused; imaging criteria read in Costerus 2020, timing in van Ettekoven 2017' },
  { id: 'in-costerus2020', label: 'Costerus JM et al. Cranial imaging and lumbar puncture in patients with suspected CNS infection (Table 3: IDSA, ESCMID, Swedish, Dutch criteria). Clin Infect Dis 2020;70:2469-75', year: 2020, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7286381/' },
  { id: 'in-ettekoven2017', label: 'van Ettekoven CN, van de Beek D, Brouwer MC. Update on community-acquired bacterial meningitis: guidance and challenges. Clin Microbiol Infect 2017;23:601-6', year: 2017, url: 'https://pubmed.ncbi.nlm.nih.gov/28478238/', note: 'abstract only' },
  { id: 'in-vandebeek2004', label: 'van de Beek D et al. Clinical features and prognostic factors in adults with bacterial meningitis. N Engl J Med 2004;351:1849-59', year: 2004, url: 'https://pubmed.ncbi.nlm.nih.gov/15509818/', note: 'abstract only' },
  { id: 'in-thomas2002', label: 'Thomas KE et al. The diagnostic accuracy of Kernig\'s sign, Brudzinski\'s sign, and nuchal rigidity in adults with suspected meningitis. Clin Infect Dis 2002;35:46-52', year: 2002, url: 'https://pubmed.ncbi.nlm.nih.gov/12060874/', note: 'abstract only' },
  { id: 'in-degans2002', label: 'de Gans J, van de Beek D. Dexamethasone in adults with bacterial meningitis. N Engl J Med 2002;347:1549-56', year: 2002, url: 'https://pubmed.ncbi.nlm.nih.gov/12432041/', note: 'abstract only' },
  { id: 'in-spanos1989', label: 'Spanos A, Harrell FE, Durack DT. Differential diagnosis of acute meningitis: an analysis of the predictive value of initial observations. JAMA 1989;262:2700-7', year: 1989, url: 'https://pubmed.ncbi.nlm.nih.gov/2810603/', note: 'abstract only' },
  { id: 'in-bja2023', label: 'McMahon A, Conrick-Martin I. Commonly encountered CNS infections in the intensive care unit (Table 1: typical CSF characteristics). BJA Educ 2023;23:212-20', year: 2023, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10201400/', note: 'secondary review table' },
  { id: 'in-msd-csf', label: 'MSD Manual Professional: cerebrospinal fluid findings in meningitis (table)', year: 2026, url: 'https://www.msdmanuals.com/professional/multimedia/table/cerebrospinal-fluid-findings-in-meningitis', note: 'secondary reference table' },
  { id: 'in-msd-abm', label: 'MSD Manual Professional: acute bacterial meningitis (initial antimicrobials table)', year: 2026, url: 'https://www.msdmanuals.com/professional/neurologic-disorders/meningitis/acute-bacterial-meningitis', note: 'secondary reference' },
  { id: 'in-kestenbaum2010', label: 'Kestenbaum LA et al. Defining cerebrospinal fluid white blood cell count reference values in neonates and young infants. Pediatrics 2010;125:257-64', year: 2010, url: 'https://pubmed.ncbi.nlm.nih.gov/20064869/', note: 'abstract only' },
  { id: 'in-shah2011', label: 'Shah SS et al. Age-specific reference values for cerebrospinal fluid protein concentration in neonates and young infants. J Hosp Med 2011;6:22-7', year: 2011, url: 'https://pubmed.ncbi.nlm.nih.gov/20629018/', note: 'abstract only' },
  { id: 'in-nigrovic2002', label: 'Nigrovic LE, Kuppermann N, Malley R. Development and validation of a multivariable predictive model to distinguish bacterial from aseptic meningitis in children (Bacterial Meningitis Score). Pediatrics 2002;110:712-9', year: 2002, url: 'https://pubmed.ncbi.nlm.nih.gov/12359784/', note: 'abstract only' },
  { id: 'in-nigrovic2007', label: 'Nigrovic LE et al. Clinical prediction rule for identifying children with CSF pleocytosis at very low risk of bacterial meningitis. JAMA 2007;297:52-60', year: 2007, url: 'https://jamanetwork.com/journals/jama/fullarticle/204883' },
  { id: 'in-nigrovic2012', label: 'Nigrovic LE, Malley R, Kuppermann N. Meta-analysis of Bacterial Meningitis Score validation studies. Arch Dis Child 2012;97:799-805', year: 2012, url: 'https://pubmed.ncbi.nlm.nih.gov/22764093/', note: 'abstract only' },
  { id: 'in-cps2014', label: 'Le Saux N, Canadian Paediatric Society. Guidelines for the management of suspected and confirmed bacterial meningitis in Canadian children older than one month of age. Paediatr Child Health 2014;19:141-6', year: 2014, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3959975/' },
  { id: 'in-cps2008', label: 'Canadian Paediatric Society: management of bacterial meningitis in children, table of therapy once susceptibilities are known (Paediatr Child Health; replaced in 2014)', year: 2008, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2804530/', note: 'table summary read' },
  { id: 'in-cro-label', label: 'Ceftriaxone for injection FDA label (DailyMed): pediatric meningitis dosing and neonatal contraindications', year: 2021, url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=8351aa37-552d-471d-b293-c564dcb6ec29' },
  { id: 'in-coggins2024', label: 'Coggins SA, Puopolo KM. Neonatal group B Streptococcus disease (Table 3 adapted from the Red Book). Pediatr Rev 2024;45:63-73', year: 2024, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10919294/' },
  { id: 'in-vanc2020', label: 'Rybak MJ et al. Therapeutic monitoring of vancomycin for serious MRSA infections: revised consensus guideline (ASHP/IDSA/PIDS/SIDP), primary recommendations table. J Pediatric Infect Dis Soc 2020;9:281-4', year: 2020, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7358040/', note: 'summary table read' },
  { id: 'in-cdc-proph', label: 'CDC Manual for the Surveillance of Vaccine-Preventable Diseases, Chapter 8: Meningococcal disease (chemoprophylaxis Table 1)', year: 2025, url: 'https://cdc.gov/surv-manual/php/table-of-contents/chapter-8-meningococcal-disease.html' },
  { id: 'in-mmwr2024', label: 'Berry I et al. Selection of antibiotics as prophylaxis for close contacts of patients with meningococcal disease in areas with ciprofloxacin resistance, United States, 2024. MMWR 2024;73(5):99-103', year: 2024, url: 'https://www.cdc.gov/mmwr/volumes/73/wr/mm7305a2.htm' },
  { id: 'in-cdc-menvax', label: 'CDC: meningococcal vaccine recommendations for health care providers', year: 2025, url: 'https://www.cdc.gov/meningococcal/hcp/vaccine-recommendations/index.html' },
  { id: 'in-healio2026', label: 'Healio: The US now has opposing childhood vaccine schedules, what to know (9 Feb 2026)', year: 2026, url: 'https://www.healio.com/news/infectious-disease/20260210/us-now-has-opposing-childhood-vaccine-schedules-what-to-know', note: 'news report' },
  { id: 'in-cdc-pcv', label: 'CDC: pneumococcal vaccine recommendations (updated Feb 2026)', year: 2026, url: 'https://www.cdc.gov/pneumococcal/hcp/vaccine-recommendations/index.html' },
  { id: 'in-tbm-def', label: 'Marais S et al. Tuberculous meningitis: a uniform case definition for use in clinical research. Lancet Infect Dis 2010;10:803-12 (criteria as tabulated in Clin Infect Dis 2017;64:501-9, Table 2)', year: 2010, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5399942/', note: 'criteria read in a reproducing table' },
  { id: 'in-cochrane-tbm', label: 'Prasad K, Singh MB, Ryan H. Corticosteroids for managing tuberculous meningitis. Cochrane Database Syst Rev 2016;4:CD002244', year: 2016, url: 'https://pubmed.ncbi.nlm.nih.gov/27121755/', note: 'abstract only' },
  { id: 'in-ngan2022', label: 'Ngan NTT, Flower B, Day JN. Treatment of cryptococcal meningitis: how have we got here and where are we going? (summarizes WHO 2022). Drugs 2022;82:1237-49', year: 2022, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9483520/', note: 'secondary review; WHO guideline page blocked by a bot check' },
  /* encephalitis */
  { id: 'in-iec2013', label: 'Venkatesan A et al. Case definitions, diagnostic algorithms, and priorities in encephalitis: consensus statement of the International Encephalitis Consortium. Clin Infect Dis 2013;57:1114-28', year: 2013, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3783060/' },
  { id: 'in-idsa2008', label: 'Tunkel AR et al. The management of encephalitis: clinical practice guidelines by the IDSA. Clin Infect Dis 2008;47:303-27', year: 2008, url: 'https://doi.org/10.1086/589747' },
  { id: 'in-acy-label', label: 'Acyclovir sodium injection FDA label (DailyMed), revised 9/2017', year: 2017, url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=d3ab226c-677d-4cb7-85cb-1c2e5012f40d' },
  { id: 'in-graus2016', label: 'Graus F et al. A clinical approach to diagnosis of autoimmune encephalitis. Lancet Neurol 2016;15:391-404', year: 2016, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5066574/' },
  { id: 'in-graus2021', label: 'Graus F et al. Updated diagnostic criteria for paraneoplastic neurologic syndromes (PNS-Care). Neurol Neuroimmunol Neuroinflamm 2021;8:e1014', year: 2021, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8237398/', note: 'text read; score and antibody tables are images' },
  { id: 'in-titulaer2013', label: 'Titulaer MJ et al. Treatment and prognostic factors for long-term outcome in patients with anti-NMDA receptor encephalitis. Lancet Neurol 2013;12:157-65', year: 2013, url: 'https://pubmed.ncbi.nlm.nih.gov/23290630/', note: 'abstract only' },
  { id: 'in-vansonderen2016', label: 'van Sonderen A et al. Anti-LGI1 encephalitis: clinical syndrome and long-term follow-up. Neurology 2016;87:1449-56', year: 2016, url: 'https://pubmed.ncbi.nlm.nih.gov/27590293/', note: 'abstract only' },
];

/* ═════════════════════════ Topic 1: meningitis */
const T1 = 'meningitis';
const meningitis: Topic = {
  id: T1,
  name: 'Bacterial and viral meningitis',
  short: 'Meningitis',
  pillar: 'infection',
  hue: 120,
  icon: 'Bug',
  oneLiner: 'Cultures, dexamethasone and antibiotics within the hour; image first only for the few who need it; then read the CSF as a pattern, not one number.',
  bigIdeas: [
    'The full triad of fever, neck stiffness and altered mental status appears in only 44% of adults, but 95% have at least two of headache, fever, neck stiffness and altered mental status.',
    'Antibiotics never wait for CT: draw blood cultures, give dexamethasone and antibiotics, then image if a CT criterion is present.',
    'CSF is read as a profile: cell type, glucose ratio, protein and opening pressure together separate bacterial, viral, tuberculous and fungal disease.',
    'Empiric therapy follows age and risk: ceftriaxone plus vancomycin; add ampicillin for neonates, infants under 3 months, adults over 50 and impaired cellular immunity.',
    'Dexamethasone helps pneumococcal meningitis in adults (unfavorable outcome 26% vs 52%) and must start before or with the first antibiotic dose.',
    'In children with pleocytosis, a Bacterial Meningitis Score of 0 means very low risk (sensitivity 98-99%), outside its exclusions and with caution under 2 months.',
  ],
  tools: ['ct-before-lp', 'empiric-abx', 'csf-interpreter', 'bms', 'prophylaxis'],
  facts: [
    { title: 'Definitions: meningitis and its kinds', body: '- Meningitis: inflammation of the leptomeninges (pia and arachnoid) with CSF pleocytosis.\n- Bacterial (pyogenic) meningitis: bacterial infection of the subarachnoid space, usually neutrophilic.\n- Aseptic meningitis: pleocytosis with negative bacterial cultures; enteroviruses and HSV-2 are common causes.\n- Meningoencephalitis: meningitis plus brain parenchymal dysfunction (confusion, seizures, focal signs).\n- Pleocytosis: CSF WBC above the age limit (>5/µL in adults; validation studies in children used ≥10/µL).', src: ['in-idsa2004', 'in-nigrovic2007', 'in-msd-csf'] },
    { title: 'Definitions: CSF terms', body: '- Opening pressure (OP): CSF pressure at LP in the lateral decubitus position, in cm H2O.\n- CSF:serum glucose ratio: CSF glucose divided by serum glucose drawn at the time of LP.\n- Traumatic tap: blood introduced by the needle; correct the WBC by subtracting 1 per 500 RBC.\n- Gram stain: direct smear; a positive stain is ≥97% specific for bacterial meningitis.', src: ['in-idsa2004', 'in-nigrovic2007', 'in-msd-csf'] },
    { title: 'Organisms by age and risk', body: '- Neonates: group B streptococcus, E. coli and other gram-negatives, Listeria monocytogenes.\n- Older infants, children, young adults: N. meningitidis and S. pneumoniae; Hib where vaccine coverage is poor.\n- Adults: S. pneumoniae (51%) and N. meningitidis (37%) in the Dutch cohort.\n- Age >50 and impaired cellular immunity: add Listeria and gram-negative rods.\n- Neurosurgery, shunt, penetrating trauma: staphylococci and gram-negative rods including Pseudomonas.', src: ['in-msd-abm', 'in-vandebeek2004'] },
    { title: 'Mechanism in two sentences', body: 'Bacteria colonize the nasopharynx, invade the bloodstream and cross the blood-brain barrier into the subarachnoid space, where host defenses are weak. Bacterial lysis triggers an inflammatory cascade that causes cerebral edema, vasculitis, raised ICP and hearing loss, which is why dexamethasone given before lysis helps.', src: ['in-idsa2004', 'in-degans2002'] },
    { title: 'Clinical features and their accuracy', body: '- Classic triad (fever, neck stiffness, altered mental status): 44% of 696 adult episodes.\n- At least 2 of 4 (headache, fever, neck stiffness, altered mental status): 95%.\n- On admission 14% were comatose and 33% had focal deficits; mortality 21% (pneumococcal 30%, meningococcal 7%).\n- Kernig and Brudzinski signs: sensitivity 5% each; nuchal rigidity 30%. Their absence rules nothing out.', src: ['in-vandebeek2004', 'in-thomas2002'] },
    { title: 'The first hour: never delay antibiotics', body: '- Blood cultures, then dexamethasone and empiric antibiotics within 1 hour of arrival (ESCMID).\n- If a CT criterion is present, give antibiotics before the CT, then LP if the scan allows.\n- NICE: LP before antibiotics only if safe and it causes no clinically significant delay.\n- Cultures are positive in 70-85% of untreated patients; antibiotics before LP lower the yield, so blood cultures come first.', src: ['in-ettekoven2017', 'in-escmid2016', 'in-nice2024', 'in-idsa2004'] },
    { title: 'CT before LP: who needs it', body: '- IDSA 2004 (from Hasbun 2001): immunocompromise, history of CNS disease (mass, stroke, focal infection), new-onset seizure within 1 week, papilledema, abnormal level of consciousness, focal neurological deficit.\n- ESCMID 2016 (narrower): focal deficit (excluding isolated cranial nerve palsy), new-onset seizures, GCS <10, severe immunocompromise.\n- In one cohort IDSA criteria flagged 64% of patients and ESCMID 39%.\n- NICE 2024: no routine imaging; do not LP with GCS ≤9, new focal signs, abnormal pupils or extensive or spreading purpura.', src: ['in-idsa2004', 'in-costerus2020', 'in-escmid2016', 'in-nice2024'], varies: true },
    { title: 'CSF in bacterial meningitis', body: '- OP 200-500 mm H2O (20-50 cm H2O); lower in neonates and infants.\n- WBC usually 1,000-5,000/µL (range <100 to >10,000), neutrophils 80-95%; about 10% are lymphocyte-predominant.\n- Glucose <40 mg/dL in only 50-60%; CSF:serum ratio ≤0.4 (children >2 months: 80% sensitive, 98% specific); ≤0.6 abnormal in term neonates.\n- Any one of glucose <34 mg/dL, ratio <0.23, protein >220 mg/dL, WBC >2,000/µL or neutrophils >1,180/µL predicted bacterial with ≥99% certainty (Spanos); none rules it out.', src: ['in-idsa2004', 'in-spanos1989'] },
    { title: 'CSF in viral, tuberculous and fungal meningitis', body: '- Viral: OP normal or mildly high; WBC 5-1,000/µL lymphocytes (neutrophils may lead in the first 24-48 h); protein mildly high; glucose normal.\n- Tuberculous: OP high; WBC 10-500/µL, lymphocytes >50%; protein >1 g/L (100 mg/dL); CSF:plasma glucose <0.5 or CSF glucose <2.2 mmol/L (40 mg/dL).\n- Fungal (cryptococcal): OP high, often ≥25 cm H2O; WBC 0-1,000/µL lymphocytes, near normal in advanced HIV; glucose normal or low.', src: ['in-bja2023', 'in-msd-csf', 'in-tbm-def'] },
    { title: 'Normal CSF in neonates and young infants', body: '- WBC 95th percentile: 19/µL at ≤28 days; 9/µL at 29-56 days (adult upper limit 5/µL).\n- Protein 95th percentile: 115 mg/dL at ≤28 days (132 at 0-14 days), 89 mg/dL at 29-56 days; falls 6.8% per week of age.\n- Glucose ratio ≤0.6 is abnormal in term neonates.', src: ['in-kestenbaum2010', 'in-shah2011', 'in-idsa2004'] },
    { title: 'Gram stain and culture yield', body: '- Gram stain positive: S. pneumoniae 90%, H. influenzae 86%, N. meningitidis 75%, gram-negative bacilli 50%, Listeria about one-third; overall 60-90%.\n- Gram-positive rods on the smear mean Listeria: add ampicillin.\n- Viral PCR (HSV, enterovirus) and cryptococcal antigen belong on the first CSF sample when the profile is lymphocytic.', src: ['in-idsa2004', 'in-iec2013'] },
    { title: 'Bacterial Meningitis Score (children)', body: '- For children 29 days-19 years with CSF WBC ≥10/µL (RBC-corrected) who have not had antibiotics within 72 h.\n- Positive Gram stain 2 points; CSF ANC ≥1,000/µL, CSF protein ≥80 mg/dL, blood ANC ≥10,000/µL, seizure before or at presentation 1 point each.\n- Score 0 = very low risk: sensitivity 98.3%, NPV 99.9% (3,295 children); meta-analysis sensitivity 99.3%, specificity 62.1%. Both misses in 2007 were <2 months old.\n- Do not use with critical illness, purpura, shunt, recent neurosurgery, immunosuppression, other bacterial infection needing admission or active Lyme disease.', src: ['in-nigrovic2002', 'in-nigrovic2007', 'in-nigrovic2012'] },
    { title: 'Empiric therapy by age and risk', body: '- <3 months: ampicillin plus cefotaxime or ceftriaxone (neonates: ampicillin plus gentamicin and cefotaxime; avoid ceftriaxone in neonates on IV calcium, with hyperbilirubinemia or postmenstrual age <41 weeks).\n- 3 months-50 years: ceftriaxone plus vancomycin.\n- >50 years or impaired cellular immunity: add ampicillin 2 g IV q4h.\n- Neurosurgery, shunt, penetrating trauma: vancomycin plus ceftazidime.\n- Encephalitic features: add acyclovir.', src: ['in-msd-abm', 'in-cro-label', 'in-cps2014', 'in-coggins2024'] },
    { title: 'Doses: children and adults', body: '- Ceftriaxone: child 100 mg/kg/day in 2 doses (max 4 g/day); adult 2 g q12h.\n- Vancomycin: child 60 mg/kg/day q6h (consensus 60-80 mg/kg/day for age ≥3 months); adult 15-20 mg/kg q8-12h, loading 20-35 mg/kg; target AUC 400-600 rather than trough only.\n- Ampicillin: child 300 mg/kg/day q4-6h (max 12 g/day); adult 2 g q4h. Neonates 100 mg/kg q8h (≤7 days) or 75 mg/kg q6h (8-28 days).\n- Cefotaxime: child 300 mg/kg/day q6h; adult 2 g q4-6h.', src: ['in-cps2014', 'in-cro-label', 'in-vanc2020', 'in-coggins2024', 'in-msd-abm'], updated: 'AUC dosing 2020' },
    { title: 'Dexamethasone', body: '- 0.15 mg/kg IV q6h for 2-4 days (adults 10 mg q6h × 4 days), first dose 10-20 min before or with the first antibiotic.\n- de Gans 2002: unfavorable outcome RR 0.59, death RR 0.48; pneumococcal unfavorable outcome 26% vs 52%.\n- IDSA: do not start once antibiotics are running; NICE: still give if within 12 h of the first antibiotic dose.\n- Continue for pneumococcus or Hib; stop for other organisms. Not for neonates (IDSA) or under 3 months (NICE).', src: ['in-idsa2004', 'in-degans2002', 'in-nice2024', 'in-cps2014'], varies: true },
    { title: 'Duration by organism', body: '- NICE 2024: meningococcus 5 days; Hib 7 days (10 if not recovered); pneumococcus 10 days; GBS 14 days; Listeria 21 days; Enterobacterales 21 days; culture-negative bacterial 10 days.\n- CPS 2014: meningococcus 5-7 days; Hib 7-10; pneumococcus 10-14; GBS 14-21 days.', src: ['in-nice2024', 'in-cps2014', 'in-cps2008'], varies: true, updated: 'Updated 2024' },
    { title: 'Meningococcal chemoprophylaxis', body: '- Close contacts: household, childcare, anyone exposed to oral secretions (kissing, mouth-to-mouth, intubation) in the 7 days before onset. Give as soon as possible; little benefit after 14 days.\n- Rifampin 10 mg/kg (max 600 mg) PO q12h × 2 days (5 mg/kg if <1 month); ceftriaxone 125 mg IM once (<15 y) or 250 mg (≥15 y); ciprofloxacin 20 mg/kg (max 500 mg) once; azithromycin 10 mg/kg (max 500 mg) once.\n- CDC 2024: stop using ciprofloxacin in an area once ≥2 resistant cases make up ≥20% of cases in 12 months.', src: ['in-cdc-proph', 'in-mmwr2024'], updated: 'Updated 2024' },
    { title: 'Prevention: vaccines in 2026', body: '- MenACWY at 11-12 years with a booster at 16 (CDC page; AAP 2026 keeps this). January 2026 CDC schedule moved routine adolescent MenACWY to shared clinical decision-making; high-risk children are still vaccinated.\n- MenB: shared decision, 2 doses 6 months apart, preferred age 16-18. MenABCWY only when both are due at the same visit.\n- PCV15 or PCV20 at 2, 4, 6 and 12-15 months; adults ≥50 years PCV20 or PCV21 (or PCV15 then PPSV23); CSF leak and cochlear implant are risk conditions.', src: ['in-cdc-menvax', 'in-healio2026', 'in-cdc-pcv'], varies: true, updated: 'Changed 2026' },
    { title: 'Tuberculous and cryptococcal meningitis', body: '- TBM: adjunctive corticosteroids cut death by about a quarter (RR 0.75, 9 trials, 1,337 people); benefit in HIV uncertain.\n- Cryptococcal (HIV, WHO 2022): one dose liposomal amphotericin B 10 mg/kg plus flucytosine 100 mg/kg/day and fluconazole 1,200 mg/day for 14 days; then fluconazole 800 mg/day ≥8 weeks.\n- OP ≥25 cm H2O with symptoms: daily therapeutic LP. Start ART 4-6 weeks after antifungals (COAT).', src: ['in-cochrane-tbm', 'in-ngan2022'] },
  ],
  traps: [
    'Sending the patient to CT before giving antibiotics: draw blood cultures and treat first; the scan can wait 10 minutes, the bacteria do not.',
    'Ruling out meningitis because Kernig and Brudzinski are negative: each has 5% sensitivity.',
    'Reading CSF glucose without a serum glucose drawn at the same time: the ratio, not the absolute value, carries the information.',
    'Forgetting ampicillin in a neonate, an infant under 3 months, an adult over 50 or a transplant patient: ceftriaxone does not cover Listeria.',
    'Giving ceftriaxone to a neonate receiving calcium-containing IV fluids or with hyperbilirubinemia.',
    'Using the Bacterial Meningitis Score in a child with purpura, a shunt or antibiotic pretreatment, or relying on it under 2 months.',
    'Starting dexamethasone hours after the first antibiotic dose under IDSA rules, or continuing it for meningococcal disease.',
    'Prescribing ciprofloxacin prophylaxis in an area with ciprofloxacin-resistant meningococci.',
  ],
};

const qMen: Question[] = [
  { id: 'meningitis-1', topic: T1, stem: 'A 34-year-old woman has fever and headache for 1 day. She is oriented, has neck stiffness and no focal signs, no papilledema and no seizure. She is not immunocompromised. What is the next step?', choices: ['CT head, then LP, then antibiotics', 'LP now, then dexamethasone and antibiotics', 'Antibiotics now, CT, then LP the next day', 'MRI brain before any LP', 'Oral antibiotics and outpatient review'], answer: 1, why: 'She meets no IDSA or ESCMID imaging criterion, so LP goes first, followed at once by dexamethasone and antibiotics (blood cultures first). Routine CT delays treatment without adding safety here. Waiting a day for LP lowers culture yield, MRI is not a pre-LP test, and oral therapy has no role.', src: ['in-idsa2004', 'in-costerus2020', 'in-ettekoven2017'] },
  { id: 'meningitis-2', topic: T1, stem: 'A 68-year-old man with fever, confusion and neck stiffness had a generalized seizure in the ambulance. Blood cultures are drawn. What is the correct order of the next steps?', choices: ['CT, then LP, then dexamethasone and antibiotics', 'LP, then CT, then antibiotics', 'Dexamethasone and antibiotics, then CT, then LP if safe', 'Antibiotics, then LP without imaging', 'Acyclovir alone until CT is read'], answer: 2, why: 'A new seizure is an imaging criterion in both IDSA and ESCMID lists, but imaging must not delay treatment: dexamethasone and antibiotics come first, then CT, then LP if the scan allows. LP without imaging ignores the criterion, and acyclovir alone leaves bacterial meningitis untreated.', src: ['in-idsa2004', 'in-costerus2020', 'in-escmid2016'] },
  { id: 'meningitis-3', topic: T1, stem: 'A 72-year-old with bacterial meningitis is starting ceftriaxone and vancomycin. He has no penicillin allergy and no immune compromise. Which drug should be added?', choices: ['Ampicillin', 'Metronidazole', 'Gentamicin', 'Azithromycin', 'Rifampin'], answer: 0, why: 'Listeria monocytogenes becomes a concern after age 50 and is intrinsically resistant to cephalosporins, so ampicillin 2 g IV q4h is added. Metronidazole belongs to sinus or otogenic regimens with anaerobes, gentamicin to neonatal regimens, and rifampin and azithromycin to prophylaxis or special cases.', src: ['in-msd-abm'] },
  { id: 'meningitis-4', topic: T1, stem: 'CSF from a 25-year-old: opening pressure 18 cm H2O, WBC 180/µL with 85% lymphocytes, protein 62 mg/dL, glucose 60 mg/dL with serum glucose 98 mg/dL, Gram stain negative. Which pattern fits best?', choices: ['Tuberculous meningitis', 'Cryptococcal meningitis', 'Partially treated bacterial meningitis', 'Viral meningitis', 'Subarachnoid hemorrhage'], answer: 3, why: 'Lymphocytic pleocytosis under 1,000/µL with a normal glucose ratio (0.61), mildly raised protein and normal opening pressure is the viral profile. TB lowers the glucose ratio and raises protein above 100 mg/dL, cryptococcus usually raises opening pressure, and partially treated bacterial disease keeps a low ratio and neutrophils.', src: ['in-bja2023', 'in-msd-csf'] },
  { id: 'meningitis-5', topic: T1, stem: 'A traumatic LP in a 6-year-old shows 160 WBC/µL and 40,000 RBC/µL. What is the corrected WBC count used in the Bacterial Meningitis Score studies?', choices: ['80/µL', '120/µL', '140/µL', '160/µL', '200/µL'], answer: 0, why: 'The validation study subtracted 1 WBC per 500 RBC: 40,000/500 = 80, and 160 − 80 = 80/µL, still pleocytosis. 120 and 140 use the wrong divisor, 160 ignores the blood, and 200 adds instead of subtracting.', src: ['in-nigrovic2007'] },
  { id: 'meningitis-6', topic: T1, stem: 'A 4-year-old has fever and CSF WBC 350/µL (60% neutrophils), CSF protein 55 mg/dL, negative Gram stain, peripheral ANC 7,800/µL and no seizure. No antibiotics were given. What does the Bacterial Meningitis Score show?', choices: ['Score 1, intermediate risk', 'Score 0, very low risk', 'Score 2, high risk', 'Not applicable at this age', 'Score 0, but only valid with CSF culture'], answer: 1, why: 'CSF ANC is 210/µL (<1,000), protein <80 mg/dL, blood ANC <10,000/µL, no seizure and a negative Gram stain: score 0, very low risk (sensitivity 98.3%, NPV 99.9%). The rule covers 29 days to 19 years and needs no culture result. Any single item would make the child not very low risk.', src: ['in-nigrovic2007', 'in-nigrovic2002'] },
  { id: 'meningitis-7', topic: T1, stem: 'A 10-day-old has fever and CSF pleocytosis. She is on IV fluids with calcium gluconate for hypocalcemia. Which cephalosporin choice is correct?', choices: ['Ceftriaxone 100 mg/kg once daily', 'Ceftriaxone given at a separate time from calcium', 'Cefotaxime with ampicillin', 'Cefazolin with gentamicin', 'No cephalosporin is needed'], answer: 2, why: 'The ceftriaxone label contraindicates it in neonates ≤28 days who need calcium-containing IV solutions, whatever the timing, because of ceftriaxone-calcium precipitates. Neonatal regimens use ampicillin plus cefotaxime (or gentamicin). Cefazolin does not penetrate CSF adequately for meningitis, and gram-negative cover is needed.', src: ['in-cro-label', 'in-msd-abm'] },
  { id: 'meningitis-8', topic: T1, stem: 'An adult with suspected pneumococcal meningitis received ceftriaxone 3 hours ago in another hospital; no dexamethasone was given. Which statement is accurate?', choices: ['Dexamethasone is mandatory now under all guidelines', 'Dexamethasone is harmful after any antibiotic dose', 'Guidelines differ: IDSA advises against it, NICE allows it within 12 h', 'Give dexamethasone only if the Gram stain is negative', 'Switch to oral prednisolone instead'], answer: 2, why: 'IDSA 2004 says not to give dexamethasone to patients already on antimicrobials, while NICE NG240 advises giving it as soon as possible if the delay is under 12 h. No guideline calls it harmful or mandatory here, and the Gram stain or oral steroids do not decide the question.', src: ['in-idsa2004', 'in-nice2024'] },
  { id: 'meningitis-9', topic: T1, stem: 'A college student is admitted with meningococcal meningitis. Her roommate, a 19-year-old, asks for prophylaxis. The local health department reports ciprofloxacin-resistant strains above the CDC threshold. Which regimen is appropriate?', choices: ['Ciprofloxacin 500 mg PO once', 'Rifampin 600 mg PO q12h for 2 days', 'Amoxicillin 500 mg PO three times a day for 5 days', 'Ceftriaxone 125 mg IM once', 'No prophylaxis for roommates'], answer: 1, why: 'A roommate is a close contact. Where resistance meets the CDC 2024 threshold, ciprofloxacin is dropped in favor of rifampin, ceftriaxone or azithromycin. Rifampin 600 mg q12h × 2 days fits; ceftriaxone at 19 years is 250 mg, not 125 mg, and amoxicillin does not clear carriage.', src: ['in-cdc-proph', 'in-mmwr2024'] },
  { id: 'meningitis-10', topic: T1, stem: 'A 38-year-old with advanced HIV has headache for 3 weeks. LP: opening pressure 38 cm H2O, WBC 12/µL, protein 70 mg/dL, glucose ratio 0.45, budding yeast on India ink. Besides induction antifungals, what is the key step?', choices: ['Start ART today', 'Acetazolamide to lower pressure', 'Daily therapeutic LP until pressure is controlled', 'Dexamethasone 0.15 mg/kg q6h', 'Repeat LP only at 2 weeks'], answer: 2, why: 'In cryptococcal meningitis an opening pressure ≥25 cm H2O with symptoms is controlled by daily therapeutic CSF drainage; pressure control is a main determinant of survival. ART is deferred 4-6 weeks (COAT), and steroids and waiting 2 weeks do not lower ICP safely here.', src: ['in-ngan2022'] },
];

const fcMen: Flashcard[] = [
  { id: 'fc-meningitis-1', topic: T1, front: 'Pleocytosis', back: 'CSF WBC above the age limit: >5/µL adults; 95th percentile 19/µL at ≤28 days and 9/µL at 29-56 days.' },
  { id: 'fc-meningitis-2', topic: T1, front: 'Classic triad frequency (van de Beek 2004)', back: 'Fever, neck stiffness, altered mental status in 44%; ≥2 of 4 (adding headache) in 95%.' },
  { id: 'fc-meningitis-3', topic: T1, front: 'Sensitivity of Kernig and Brudzinski signs', back: '5% each; nuchal rigidity 30% (Thomas 2002).' },
  { id: 'fc-meningitis-4', topic: T1, front: 'IDSA criteria for CT before LP', back: 'Immunocompromise, CNS disease history, seizure within 1 week, papilledema, abnormal consciousness, focal deficit.' },
  { id: 'fc-meningitis-5', topic: T1, front: 'ESCMID criteria for imaging before LP', back: 'Focal deficit (not isolated cranial nerve palsy), new-onset seizures, GCS <10, severe immunocompromise.' },
  { id: 'fc-meningitis-6', topic: T1, front: 'Abnormal CSF:serum glucose ratio', back: '≤0.4 (children >2 months and adults); ≤0.6 in term neonates.' },
  { id: 'fc-meningitis-7', topic: T1, front: 'Traumatic tap correction', back: 'Subtract 1 WBC for every 500 RBC/µL.' },
  { id: 'fc-meningitis-8', topic: T1, front: 'Bacterial Meningitis Score items', back: 'Positive Gram stain (2); CSF ANC ≥1,000; CSF protein ≥80 mg/dL; blood ANC ≥10,000; seizure (1 each). 0 = very low risk.' },
  { id: 'fc-meningitis-9', topic: T1, front: 'Gram stain yield by organism', back: 'Pneumococcus 90%, H. influenzae 86%, meningococcus 75%, gram-negative bacilli 50%, Listeria about 1/3.' },
  { id: 'fc-meningitis-10', topic: T1, front: 'Pediatric ceftriaxone for meningitis', back: '100 mg/kg/day (50 mg/kg q12h), maximum 4 g/day.' },
  { id: 'fc-meningitis-11', topic: T1, front: 'Dexamethasone dose and timing', back: '0.15 mg/kg IV q6h for 2-4 days (adults 10 mg q6h × 4 days), 10-20 min before or with the first antibiotic.' },
  { id: 'fc-meningitis-12', topic: T1, front: 'Who gets empiric ampicillin', back: 'Neonates, infants <3 months, adults >50 years, impaired cellular immunity, or gram-positive rods on the smear (Listeria).' },
  { id: 'fc-meningitis-13', topic: T1, front: 'Rifampin prophylaxis for meningococcal contacts', back: '10 mg/kg (max 600 mg) PO q12h × 2 days; 5 mg/kg if <1 month.' },
  { id: 'fc-meningitis-14', topic: T1, front: 'TB meningitis CSF (uniform case definition)', back: 'Clear; 10-500 cells/µL; lymphocytes >50%; protein >1 g/L; glucose ratio <50% or <2.2 mmol/L.' },
  { id: 'fc-meningitis-15', topic: T1, front: 'Neonatal ceftriaxone contraindications', back: 'Hyperbilirubinemia, postmenstrual age <41 weeks, and ≤28 days when IV calcium is needed.' },
];

const caseMen: CaseFile[] = [
  {
    id: 'case-meningitis-1', topic: T1, title: 'Febrile infant with a bulging fontanelle', setting: 'Pediatric emergency department',
    steps: [
      { prompt: 'A 7-month-old (8 kg), unvaccinated, has 24 h of fever, irritability and vomiting. The fontanelle is full. She is drowsy but rousable; no rash, no focal signs. What first?', data: [{ label: 'Temperature', value: '39.6 °C', flag: 'high' }, { label: 'Heart rate', value: '178/min', flag: 'high' }, { label: 'Capillary refill', value: '3 s', flag: 'high' }], choices: [
        { text: 'IV access, blood culture, fluid bolus, then LP if stable', correct: true, feedback: 'Stabilize circulation, draw cultures, and plan LP: she has no focal signs, seizures or coma, so imaging is not required first. NICE stabilizes shock before LP.' },
        { text: 'CT head before anything else', feedback: 'CT delays cultures and antibiotics. She meets no CT criterion; a full fontanelle in an infant is not papilledema.' },
        { text: 'Oral antibiotics and review in 24 h', feedback: 'A drowsy febrile infant with a full fontanelle needs parenteral therapy and LP.' },
        { text: 'Wait for blood count before acting', feedback: 'Waiting for labs delays the first antibiotic dose without changing the plan.' },
      ] },
      { prompt: 'LP succeeds. While CSF is processed, what do you give and in what order?', choices: [
        { text: 'Ceftriaxone and vancomycin; dexamethasone 4 h later', feedback: 'Dexamethasone must start before or with the first antibiotic dose to count.' },
        { text: 'Dexamethasone 1.2 mg, then ceftriaxone 400 mg and vancomycin 120 mg', correct: true, feedback: '0.15 mg/kg × 8 kg = 1.2 mg dexamethasone, then ceftriaxone 50 mg/kg (400 mg) and vancomycin 15 mg/kg (120 mg). Dexamethasone fits her age (>3 months).' },
        { text: 'Ampicillin and gentamicin', feedback: 'That is a neonatal regimen; at 7 months the targets are pneumococcus, meningococcus and Hib.' },
        { text: 'Acyclovir alone', feedback: 'Acyclovir covers HSV but leaves bacterial meningitis untreated.' },
      ] },
      { prompt: 'CSF results are back.', data: [{ label: 'WBC', value: '2,800/µL, 92% neutrophils', flag: 'high' }, { label: 'Protein', value: '180 mg/dL', flag: 'high' }, { label: 'Glucose', value: '18 mg/dL (serum 104)', flag: 'low' }, { label: 'Gram stain', value: 'Gram-negative coccobacilli' }], choices: [
        { text: 'Likely H. influenzae: continue dexamethasone, check β-lactamase', correct: true, feedback: 'Ratio 0.17, neutrophils and gram-negative coccobacilli in an unvaccinated infant point to Hib. Dexamethasone continues for Hib; ceftriaxone covers β-lactamase producers.' },
        { text: 'Viral pattern: stop antibiotics', feedback: 'Neutrophils, a ratio of 0.17 and organisms on the smear are bacterial.' },
        { text: 'Likely Listeria: add ampicillin', feedback: 'Listeria is a gram-positive rod and rare at this age.' },
        { text: 'Stop dexamethasone: it helps only pneumococcus', feedback: 'Pediatric evidence for dexamethasone is strongest for Hib; continue it.' },
      ] },
      { prompt: 'Culture grows Hib, ceftriaxone-susceptible. How long to treat and who needs follow-up?', choices: [
        { text: '3 days, no follow-up', feedback: 'Too short; Hib needs 7-10 days.' },
        { text: '7-10 days, with formal hearing assessment', correct: true, feedback: 'NICE: 7 days (10 if not recovered); CPS 7-10 days. Audiology testing is part of follow-up after bacterial meningitis.' },
        { text: '21 days as for gram-negative enteric organisms', feedback: '21 days is for Enterobacterales and Listeria, not Hib.' },
        { text: '14 days with repeat LP at 48 h', feedback: 'Repeat LP is not routine for common pathogens that respond.' },
      ] },
    ],
    takeaway: 'Treat first, image only for criteria, give dexamethasone with the first dose, and read CSF as a pattern: neutrophils plus a ratio of 0.17 plus organisms on Gram stain is bacterial until proven otherwise.',
    src: ['in-nice2024', 'in-cps2014', 'in-idsa2004'],
  },
  {
    id: 'case-meningitis-2', topic: T1, title: 'Confused 66-year-old on prednisone', setting: 'Adult emergency department',
    steps: [
      { prompt: 'A 66-year-old (70 kg) on prednisone 20 mg/day for polymyalgia has 2 days of fever and headache and is now confused (GCS 13). No papilledema. Blood cultures are drawn. What next?', data: [{ label: 'Temperature', value: '38.9 °C', flag: 'high' }, { label: 'GCS', value: '13', flag: 'low' }], choices: [
        { text: 'CT now, antibiotics after the scan is read', feedback: 'Antibiotics must not wait for CT.' },
        { text: 'Dexamethasone and antibiotics now, then CT, then LP', correct: true, feedback: 'Immunosuppression and abnormal consciousness are IDSA criteria for imaging, so treatment comes first and LP follows a safe scan.' },
        { text: 'LP immediately without imaging', feedback: 'He meets IDSA imaging criteria; ESCMID would also flag severe immunocompromise.' },
        { text: 'Observe until GCS falls below 10', feedback: 'Delay raises mortality.' },
      ] },
      { prompt: 'Which regimen do you order?', choices: [
        { text: 'Ceftriaxone 2 g q12h + vancomycin 15-20 mg/kg + ampicillin 2 g q4h', correct: true, feedback: 'Age >50 and steroid immunosuppression both call for Listeria cover with ampicillin.' },
        { text: 'Ceftriaxone 2 g q12h alone', feedback: 'Misses resistant pneumococcus and Listeria.' },
        { text: 'Meropenem alone', feedback: 'Not the guideline empiric regimen and no vancomycin for resistant pneumococcus.' },
        { text: 'Ceftriaxone and vancomycin only', feedback: 'Misses Listeria, which cephalosporins do not treat.' },
      ] },
      { prompt: 'CT is normal. CSF follows.', data: [{ label: 'WBC', value: '650/µL, 70% neutrophils', flag: 'high' }, { label: 'Protein', value: '160 mg/dL', flag: 'high' }, { label: 'Glucose ratio', value: '0.35', flag: 'low' }, { label: 'Gram stain', value: 'Gram-positive rods' }], choices: [
        { text: 'Listeria: keep ampicillin, consider stopping vancomycin', correct: true, feedback: 'Gram-positive rods in this host mean Listeria; ampicillin is the backbone. Gram stain detects Listeria in only about one-third, so a negative smear would not have excluded it.' },
        { text: 'Contaminant: stop ampicillin', feedback: 'Gram-positive rods in CSF of an immunosuppressed older adult are Listeria until proved otherwise.' },
        { text: 'Pneumococcus: continue dexamethasone 4 days', feedback: 'Pneumococci are gram-positive diplococci, not rods.' },
        { text: 'Viral: stop antibiotics', feedback: 'Neutrophils and a ratio of 0.35 are not viral.' },
      ] },
      { prompt: 'Culture confirms Listeria monocytogenes. What about dexamethasone and duration?', choices: [
        { text: 'Continue dexamethasone 4 days; treat 10 days', feedback: 'Dexamethasone benefit is for pneumococcus (and Hib); 10 days is too short for Listeria.' },
        { text: 'Stop dexamethasone; treat 21 days', correct: true, feedback: 'NICE stops dexamethasone for organisms other than pneumococcus or Hib and treats Listeria for 21 days.' },
        { text: 'Stop dexamethasone; treat 5 days', feedback: '5 days is the meningococcal course.' },
        { text: 'Add rifampin prophylaxis for contacts', feedback: 'Listeria is foodborne; contact prophylaxis is for meningococcus and Hib.' },
      ] },
    ],
    takeaway: 'Age over 50 or impaired cellular immunity means ampicillin from the first dose; gram-positive rods mean Listeria; dexamethasone stops when the organism is not pneumococcus or Hib.',
    src: ['in-idsa2004', 'in-msd-abm', 'in-nice2024'],
  },
];

/* ═════════════════════════ Topic 2: encephalitis (filled below) */
const T2 = 'encephalitis';
const encephalitis: Topic = {
  id: T2, name: 'Encephalitis, infectious and autoimmune', short: 'Encephalitis', pillar: 'infection', hue: 130, icon: 'Flame',
  oneLiner: '', bigIdeas: [], tools: ['iec-criteria', 'acyclovir-dose', 'graus-ae', 'antibody-match'], facts: [], traps: [],
};
const qEnc: Question[] = [];
const fcEnc: Flashcard[] = [];
const caseEnc: CaseFile[] = [];

export const DOMAIN: Domain = {
  sources,
  topics: [meningitis, encephalitis],
  questions: [...qMen, ...qEnc],
  flashcards: [...fcMen, ...fcEnc],
  cases: [...caseMen, ...caseEnc],
  notConfirmed: [
    'ESCMID 2016 full text could not be opened (publisher refused); its imaging criteria come from a 2020 cohort paper that tabulates them, and its dosing tables were not read.',
    'IDSA 2004 tables (empiric regimens, doses, durations) are images; empiric regimens by age were taken from MSD Manual and doses from the Canadian Paediatric Society and FDA labels.',
    'Neonatal cefotaxime and ceftazidime doses are not given here: no primary neonatal dosing table was read.',
    'WHO 2022 cryptococcal guideline was read through a 2022 review because the guideline page required a bot check.',
    'Typical CSF ranges for viral and fungal meningitis come from review tables (BJA Education 2023, MSD Manual), not a guideline.',
    'Dexamethasone 10-mg cap for heavier children is inferred from the 10-mg adult dose; IDSA states 0.15 mg/kg without a cap in the text read.',
    'No verified alternative empiric regimen for severe beta-lactam allergy is given.',
  ],
};
