import type { CaseFile, Domain, Flashcard, Question, Source, Topic } from '../types';

/* Domain `local`: lesion localization, spinal cord and roots, cranial nerves, eyes and pupils.
   Checked facts: /mnt/project-files/neuro-work/verified-local.md */

const sources: Source[] = [
  { id: 'lc-isncsci2019', label: 'Rupp R, Biering-Sørensen F, Burns SP, et al. International Standards for Neurological Classification of Spinal Cord Injury: revised 2019. Top Spinal Cord Inj Rehabil 2021;27(2):1-22', year: 2021, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8152171/', note: 'read on the PMC web page (no XML full text)' },
  { id: 'lc-kirshblum2022', label: 'Kirshblum S, Schmidt Read M, Rupp R. Classification challenges of the 2019 revised ISNCSCI. Spinal Cord 2022;60:11-17', year: 2022, url: 'https://doi.org/10.1038/s41393-021-00648-y', note: 'abstract only' },
  { id: 'lc-krassioukov2021', label: 'Krassioukov A, Linsenmeyer TA, Beck LA, et al. Evaluation and management of autonomic dysreflexia and other autonomic dysfunctions: preventing the highs and lows. Consortium for Spinal Cord Medicine clinical practice guideline. Top Spinal Cord Inj Rehabil 2021;27(2):225-290', year: 2021, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8152175' },
  { id: 'lc-nice-ng234', label: 'NICE guideline NG234. Spinal metastases and metastatic spinal cord compression. 6 September 2023', year: 2023, url: 'https://www.nice.org.uk/guidance/ng234' },
  { id: 'lc-cochrane2015', label: 'George R, Jeba J, Ramkumar G, et al. Interventions for the treatment of metastatic extradural spinal cord compression in adults. Cochrane Database Syst Rev 2015;(9):CD006716', year: 2015, url: 'https://doi.org/10.1002/14651858.CD006716.pub3', note: 'abstract only' },
  { id: 'lc-ces2023', label: 'GIRFT / British Association of Spine Surgeons. National Suspected Cauda Equina Syndrome Pathway, February 2023', year: 2023, url: 'https://spinal.co.uk/wp-content/uploads/2023/08/National-Suspected-Cauda-Equina-Pathway-February-2023-FINAL-V1-1.pdf' },
  { id: 'lc-paul2025', label: 'Paul JE, Udovic LA, Oman K, et al. Conus medullaris termination: assessing safety of spinal anesthesia in the L2-L3 interspace. Acta Anaesthesiol Scand 2025;69:e14580', year: 2025, url: 'https://doi.org/10.1111/aas.14580', note: 'abstract only' },
  { id: 'lc-nasr2016', label: 'Nasr AY. Vertebral level and measurements of conus medullaris and dural sac termination: anatomical and MRI study. Folia Morphol 2016;75:287-99', year: 2016, url: 'https://pubmed.ncbi.nlm.nih.gov/26806431/', note: 'abstract only' },
  { id: 'lc-tmcwg2002', label: 'Transverse Myelitis Consortium Working Group. Proposed diagnostic criteria and nosology of acute transverse myelitis. Neurology 2002;59:499-505', year: 2002, url: 'https://doi.org/10.1212/wnl.59.4.499', note: 'abstract only; criteria items from memory' },
  { id: 'lc-iyer2016', label: 'Iyer S, Kim HJ. Cervical radiculopathy. Curr Rev Musculoskelet Med 2016;9:272-80', year: 2016, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4958381/' },
  { id: 'lc-statpearls-lsr', label: 'Alexander CE, Weisbrod LJ, Varacallo M. Lumbosacral radiculopathy. StatPearls (NCBI Bookshelf), 2026 edition', year: 2026, url: 'https://www.ncbi.nlm.nih.gov/books/NBK430837/', note: 'secondary review' },
  { id: 'lc-msd-lsr', label: 'Moley PJ. Lumbosacral radiculopathy. MSD Manual Professional Edition, reviewed October 2026', year: 2026, url: 'https://www.msdmanuals.com/professional/musculoskeletal-and-connective-tissue-disorders/neck-and-back-pain/lumbosacral-radiculopathy', note: 'secondary review' },
  { id: 'lc-ninds1993', label: 'Hallett M. NINDS myotatic reflex scale. Neurology 1993;43:2723', year: 1993, url: 'https://doi.org/10.1212/wnl.43.12.2723', note: 'no abstract; scale read in a 2021 table (lc-mjms2021)' },
  { id: 'lc-mjms2021', label: 'Comparison between the NINDS myotatic reflex scale and the British scale (Table 1). Malays J Med Sci 2021;28(2):48-62', year: 2021, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8075597/', note: 'secondary table' },
  { id: 'lc-lees2019', label: 'Lees AJ, Hurwitz B. Testing the reflexes. BMJ (Essentials), author manuscript, UCL Discovery', year: 2019, url: 'https://discovery-pp.ucl.ac.uk/10084857/3/Lees%20Testing%20the%20reflexes.pdf', note: 'author manuscript; publication year from memory' },
  { id: 'lc-statpearls-clonus', label: 'Zimmerman B, Hubbard JB. Clonus. StatPearls (NCBI Bookshelf), 2026 edition', year: 2026, url: 'https://www.ncbi.nlm.nih.gov/books/NBK534862/', note: 'secondary review' },
  { id: 'lc-mrc', label: 'Medical Research Council. MRC Muscle Scale (Aids to the Examination of the Peripheral Nervous System, Memorandum No. 45). UKRI, Open Government Licence', year: 1976, url: 'https://www.ukri.org/councils/mrc/facilities-and-resources/find-an-mrc-facility-or-resource/mrc-muscle-scale/', note: 'grade wording read in the MSD table adapted from the MRC scale' },
  { id: 'lc-msd-mrc', label: 'MSD Manual Professional Edition. Grades of muscle strength (adapted from the MRC Muscle Scale)', year: 2026, url: 'https://www.msdmanuals.com/professional/multimedia/table/grades-of-muscle-strength-a' },
  { id: 'lc-msd-aphasia', label: 'MSD Manual Professional Edition. Types of aphasia (table)', year: 2026, url: 'https://www.msdmanuals.com/professional/multimedia/table/types-of-aphasia', note: 'secondary table' },
  { id: 'lc-litfl-brainstem', label: 'Life in the Fast Lane. Neuro 101: brainstem (brainstem stroke syndromes)', year: 2024, url: 'https://litfl.com/neuro-101-brainstem/', note: 'secondary educational source' },
  { id: 'lc-kattah2009', label: 'Kattah JC, Talkad AV, Wang DZ, Hsieh YH, Newman-Toker DE. HINTS to diagnose stroke in the acute vestibular syndrome: three-step bedside oculomotor examination more sensitive than early MRI diffusion-weighted imaging. Stroke 2009;40:3504-10', year: 2009, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4593511/' },
  { id: 'lc-grace3', label: 'Edlow JA, Carpenter C, Akhter M, et al. Guidelines for reasonable and appropriate care in the emergency department 3 (GRACE-3): acute dizziness and vertigo in the emergency department. Acad Emerg Med 2023;30:442-86', year: 2023, url: 'https://doi.org/10.1111/acem.14728', note: 'abstract only' },
  { id: 'lc-aan2012', label: 'Gronseth GS, Paduga R. Evidence-based guideline update: steroids and antivirals for Bell palsy. Report of the Guideline Development Subcommittee of the American Academy of Neurology. Neurology 2012;79:2209-13 (reaffirmed 21 February 2026)', year: 2012, url: 'https://www.aan.com/Guidelines/home/GuidelineDetail/574', note: 'abstract and AAN guideline page' },
  { id: 'lc-aaohns2013', label: 'Baugh RF, Basura GJ, Ishii LE, et al. Clinical practice guideline: Bell’s palsy. Otolaryngol Head Neck Surg 2013;149(3 Suppl):S1-27', year: 2013, url: 'https://doi.org/10.1177/0194599813505967', note: 'abstract (action statements) only' },
  { id: 'lc-sullivan2007', label: 'Sullivan FM, Swan IR, Donnan PT, et al. Early treatment with prednisolone or acyclovir in Bell’s palsy. N Engl J Med 2007;357:1598-607', year: 2007, url: 'https://doi.org/10.1056/NEJMoa072006', note: 'abstract only' },
  { id: 'lc-engstrom2008', label: 'Engström M, Berg T, Stjernquist-Desatnik A, et al. Prednisolone and valaciclovir in Bell’s palsy: a randomised, double-blind, placebo-controlled, multicentre trial. Lancet Neurol 2008;7:993-1000', year: 2008, url: 'https://doi.org/10.1016/S1474-4422(08)70221-7', note: 'abstract only' },
  { id: 'lc-babl2022', label: 'Babl FE, Herd D, Borland ML, et al. Efficacy of prednisolone for Bell palsy in children: a randomized, double-blind, placebo-controlled, multicenter trial. Neurology 2022;99:e2241-52', year: 2022, url: 'https://doi.org/10.1212/WNL.0000000000201164', note: 'abstract only' },
  { id: 'lc-davagnanam2013', label: 'Davagnanam I, Fraser CL, Miszkiel K, Daniel CS, Plant GT. Adult Horner’s syndrome: a combined clinical, pharmacological, and imaging algorithm. Eye 2013;27:291-8', year: 2013, url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3597883/' },
  { id: 'lc-nguyen2020', label: 'Nguyen MTB, Farahvash A, Zhang A, Micieli JA. Apraclonidine for the pharmacologic confirmation of acute Horner syndrome. J Neurol Sci 2020;419:117190', year: 2020, url: 'https://pubmed.ncbi.nlm.nih.gov/33075593/', note: 'abstract only' },
  { id: 'lc-gish2025', label: 'Gish P, Kim I, Kapoor R, Jones SC. Systemic toxicity with use of apraclonidine ophthalmic drops in pediatric patients (FDA Adverse Event Reporting System). JAMA Ophthalmol 2025;143:1061-5', year: 2025, url: 'https://doi.org/10.1001/jamaophthalmol.2025.4243', note: 'abstract only' },
  { id: 'lc-eyewiki-aniso', label: 'EyeWiki (American Academy of Ophthalmology). Anisocoria', year: 2025, url: 'https://eyewiki.org/Anisocoria', note: 'secondary educational source' },
  { id: 'lc-trobe-aniso', label: 'Trobe JD. Anisocoria overview. Neuro-Ophthalmology Virtual Education Library (NOVEL), University of Utah', year: 2020, url: 'https://novel.utah.edu/collection-materials/jonathan-trobe/fingertips/Pupil_Disorders/Anisocoria_Overview.html' },
  { id: 'lc-trobe-vf', label: 'Trobe JD. Visual fields: localizing the lesion. Neuro-Ophthalmology Virtual Education Library (NOVEL), University of Utah', year: 2020, url: 'https://novel.utah.edu/collection-materials/jonathan-trobe/fingertips/Visual_Fields/Localizing_The_Lesion.html' },
  { id: 'lc-eyewiki-ino', label: 'EyeWiki (American Academy of Ophthalmology). Internuclear ophthalmoplegia', year: 2025, url: 'https://eyewiki.aao.org/Internuclear_Ophthalmoplegia', note: 'secondary educational source' },
  { id: 'lc-tamhankar2013', label: 'Tamhankar MA, Biousse V, Ying GS, et al. Isolated third, fourth, and sixth cranial nerve palsies from presumed microvascular versus other causes: a prospective study. Ophthalmology 2013;120:2264-9', year: 2013, url: 'https://pubmed.ncbi.nlm.nih.gov/23747163/', note: 'abstract only' },
  { id: 'lc-alhamami2026', label: 'Alhamami MA. Modern management of third nerve palsy: neuroimaging triage and surgical rehabilitation. Front Neurol 2026;17:1971851', year: 2026, url: 'https://doi.org/10.3389/fneur.2026.1971851', note: 'abstract only; narrative review' },
];

const fc = (topic: string, n: number, front: string, back: string): Flashcard => ({ id: `fc-${topic}-${n}`, topic, front, back });

/* ═════════════════════════════════════════ Topics */
const topics: Topic[] = [
  {
    id: 'localization',
    name: 'Lesion localization',
    short: 'Localize',
    pillar: 'foundations',
    hue: 265,
    icon: 'Brain',
    oneLiner: 'Find the level first: UMN or LMN, which side, which modalities, and whether one lesion explains everything.',
    bigIdeas: [
      'Upper motor neuron signs (spasticity, brisk reflexes, extensor plantar) put the lesion in the brain or cord; lower motor neuron signs (wasting, fasciculations, hyporeflexia) put it from the anterior horn outward.',
      'Know where each pathway crosses: corticospinal and dorsal column pathways in the medulla, spinothalamic within 1-2 segments of entry in the cord, cerebellar output twice (so cerebellar signs are ipsilateral).',
      'Crossed signs, a cranial nerve deficit on one side and a body deficit on the other, mean brainstem.',
      'Cortical lesions add what nothing else can: aphasia, neglect, apraxia, cortical sensory loss and field cuts; face-arm > leg is MCA, leg > arm is ACA.',
      'Test fluency, comprehension, repetition and naming: repetition separates perisylvian (Broca, Wernicke, conduction) from transcortical aphasias.',
      'Prefer one lesion that explains every finding; if none does, think of several lesions (MS, metastases, emboli) or a diffuse process.',
    ],
    tools: ['lesion-localizer', 'umn-lmn', 'reflex-hammer', 'homunculus', 'aphasia-classifier'],
    facts: [
      { title: 'Terms used in this topic', body: '- Neuraxis: the nervous system from cortex to muscle, read as a ladder of levels\n- Upper motor neuron (UMN): cortex-to-cord motor pathway (corticospinal, corticobulbar); lower motor neuron (LMN): anterior horn cell or cranial nerve motor nucleus, its root, plexus and nerve\n- Myotome / dermatome: the muscles / skin supplied by one root\n- Babinski sign: extensor plantar response, consistent great-toe dorsiflexion\n- Hoffmann sign: thumb flexes and adducts when the middle fingernail is flicked\n- Clonus: rhythmic, oscillating stretch reflex\n- Crossed (alternating) syndrome: cranial nerve sign on one side, long-tract sign on the other\n- Aphasia: loss of language; dysarthria: faulty articulation with normal language\n- Neglect: failure to attend to one side of space; apraxia: cannot perform a learned movement despite intact power and comprehension\n- Astereognosis: cannot identify an object by touch despite intact primary sensation', src: ['lc-lees2019', 'lc-statpearls-clonus', 'lc-isncsci2019', 'lc-msd-aphasia'] },
      { title: 'UMN versus LMN signs', body: '- UMN: weakness in a pyramidal pattern, spasticity (velocity-dependent), brisk reflexes, clonus, extensor plantar, Hoffmann sign; little wasting\n- LMN: weakness in a root, nerve or segmental pattern, flaccid tone, reduced or absent reflexes, early wasting, fasciculations\n- Both together without sensory loss: ALS\n- An acute cord or massive cerebral lesion can be flaccid and areflexic at first (spinal shock)', src: ['lc-lees2019', 'lc-statpearls-clonus'] },
      { title: 'The pyramidal pattern', body: 'Corticospinal weakness is greatest in the arm extensors and leg flexors (the leg extensors, which hold you up, are relatively strong); fine finger movements go first. Pronator drift (the outstretched supinated arm pronates and sinks with eyes closed) is a sensitive bedside sign of mild UMN weakness.', src: ['lc-lees2019'] },
      { title: 'Where the pathways cross', body: '- Lateral corticospinal tract: crosses at the pyramidal decussation in the lower medulla; in the cord it controls the same side\n- Dorsal columns (position, vibration, fine touch): ascend on the same side and cross in the lower medulla (medial lemniscus)\n- Spinothalamic (pain, temperature): cross in the anterior white commissure within 1-2 segments of entry\n- Cerebellum: output crosses, the corticospinal tract crosses back, so a hemisphere lesion causes ipsilateral ataxia', src: ['lc-isncsci2019', 'lc-litfl-brainstem'] },
      { title: 'Brainstem: crossed syndromes', body: '- Midbrain (Weber): ipsilateral CN III palsy + contralateral hemiparesis\n- Ventral pons (Millard-Gubler): ipsilateral CN VI and/or VII palsy + contralateral hemiparesis\n- Lateral medulla (Wallenberg; PICA or vertebral artery): ipsilateral face pain/temperature loss, Horner, ataxia, dysphagia, hoarseness, vertigo; contralateral body pain/temperature loss; no weakness\n- Medial medulla: ipsilateral tongue weakness (deviates toward the lesion), contralateral hemiparesis and loss of position sense\n- Bilateral basis pontis (basilar occlusion): locked-in, awake with vertical eye movements kept', src: ['lc-litfl-brainstem'] },
      { title: 'Cortex: the homunculus and vascular territory', body: 'On the precentral gyrus the leg and foot lie on the medial surface (anterior cerebral artery) and the trunk, arm, hand and face over the convexity (middle cerebral artery). MCA lesions weaken face and arm more than leg; ACA lesions weaken the leg more than the arm and may add abulia and urinary incontinence. A destructive frontal lesion turns the eyes toward the lesion.', src: ['lc-msd-aphasia', 'lc-lees2019'] },
      { title: 'Aphasia types: four tests', body: '- Broca: nonfluent, comprehension good, repetition impaired (left inferior frontal)\n- Wernicke: fluent with paraphasias, comprehension poor, repetition impaired (left posterior superior temporal)\n- Conduction: fluent, comprehension good, repetition impaired (subcortical near the superior temporal gyrus / inferior parietal)\n- Global: everything impaired (large left perisylvian)\n- Transcortical motor: nonfluent, repetition normal; transcortical sensory: fluent, poor comprehension, repetition normal; mixed transcortical: both, repetition normal\n- Anomic: fluent, comprehension and repetition normal, naming impaired (least localizing)', src: ['lc-msd-aphasia'] },
      { title: 'Other cortical signs', body: '- Non-dominant (usually right) parietal: left neglect, anosognosia, dressing apraxia, extinction to double simultaneous stimulation\n- Dominant angular gyrus (Gerstmann): agraphia, acalculia, finger agnosia, left-right disorientation\n- Parietal cortex: astereognosis and agraphesthesia with intact primary sensation\n- Occipital: contralateral homonymous hemianopia, often macular sparing', src: ['lc-msd-aphasia', 'lc-trobe-vf'] },
      { title: 'Internal capsule and lacunes', body: 'Fibres for the whole contralateral half of the body run through the posterior limb of the internal capsule, so a small deep (lacunar) infarct can cause pure motor hemiparesis with face, arm and leg equally weak and no cortical signs. The same pattern arises in the basis pontis.', src: ['lc-litfl-brainstem', 'lc-lees2019'] },
      { title: 'Thalamus', body: 'The ventral posterolateral (body) and ventral posteromedial (face) nuclei relay all sensory modalities; a lesion gives contralateral loss of all sensation over face, arm and leg (pure sensory stroke). Weeks later some patients develop central post-stroke pain.', src: ['lc-litfl-brainstem'] },
      { title: 'Basal ganglia and cerebellum', body: '- Basal ganglia: abnormal movement (parkinsonism, chorea, dystonia; hemiballismus from the subthalamic nucleus) on the opposite side, with normal power, sensation and reflexes\n- Cerebellar hemisphere: ipsilateral dysmetria, intention tremor, dysdiadochokinesia\n- Cerebellar vermis (midline): truncal and gait ataxia with normal limb tests; a patient who cannot walk may still pass finger-nose testing', src: ['lc-kattah2009'] },
      { title: 'Reflex grading (NINDS) and root levels', body: '- NINDS scale: 0 absent; 1 small, less than normal (trace or with reinforcement); 2 lower half of normal; 3 upper half of normal; 4 enhanced, more than normal (includes clonus)\n- Biceps C5-C6; brachioradialis C6; triceps C7 (C7-C8); patellar L3-L4 (L2-L4); Achilles S1 (S1-S2)\n- Reinforce before calling a reflex absent (Jendrassik: hook hands and pull, or clench the jaw)\n- Asymmetry and clonus matter more than a symmetric 3', src: ['lc-ninds1993', 'lc-mjms2021', 'lc-lees2019', 'lc-statpearls-clonus'] },
      { title: 'MRC muscle power scale', body: '- 5 full strength against resistance\n- 4 active movement against moderate resistance\n- 3 against gravity but not resistance\n- 2 with gravity eliminated\n- 1 visible or palpable contraction, no or trace movement\n- 0 no contraction\nISNCSCI uses the same 0-5 grades in muscle-specific positions, plus NT (not testable).', src: ['lc-mrc', 'lc-msd-mrc', 'lc-isncsci2019'] },
      { title: 'Sensory modalities and their tracts', body: '- Pain and temperature: small fibres → spinothalamic tract (crosses in the cord)\n- Position, vibration, fine touch: large fibres → dorsal columns (cross in the medulla)\n- A sensory level on the trunk = cord; split sensation (pain lost on one side, position on the other) = hemicord; loss of all modalities over half the face and body = thalamus or a large hemispheric lesion\n- Stocking-glove loss = length-dependent polyneuropathy', src: ['lc-isncsci2019'] },
      { title: 'Peripheral levels: root, plexus, nerve, NMJ, muscle', body: '- Root: radiating pain, dermatomal sensory loss, myotomal weakness, one reflex lost\n- Plexus: one limb, deficits crossing root and nerve boundaries\n- Peripheral nerve: one nerve territory (mononeuropathy) or distal symmetric (polyneuropathy, ankle jerks first)\n- Neuromuscular junction: fatigable ptosis, diplopia, bulbar and proximal weakness; sensation and reflexes normal\n- Muscle: symmetric proximal weakness, normal sensation, reflexes kept until late', src: ['lc-iyer2016', 'lc-statpearls-lsr'] },
      { title: 'One lesion or many?', body: 'Ask in order: is it neurological; which level (UMN/LMN, crossed signs, cortical signs, sensory pattern); which side; then the tempo (sudden = vascular; over days = inflammatory or infective; over months = degenerative or neoplastic). If one level cannot explain every sign, consider multifocal disease (MS, metastases, vasculitis, multiple emboli) or a diffuse cause.', src: ['lc-litfl-brainstem', 'lc-kattah2009'] },
      { title: 'Children: what is different', body: '- An extensor plantar response is normal in infants and is not a reliable UMN sign before walking age\n- Gowers sign (pushing up off the thighs to stand) in a young boy points to proximal muscle weakness (Duchenne dystrophy)\n- Floppy infant: central (alert, poor head control, normal or brisk reflexes) vs peripheral (alert but weak, areflexic: SMA, congenital myasthenia, infant botulism)', src: ['lc-lees2019'] },
    ],
    traps: [
      'Calling a symmetric grade 3 reflex abnormal: grades 2 and 3 are both normal; asymmetry, spread and clonus are what count.',
      'Expecting brisk reflexes in an acute stroke or cord injury: the first hours to weeks can be flaccid and areflexic.',
      'Forgetting double crossing: a right cerebellar hemisphere lesion causes RIGHT-sided ataxia.',
      'Labelling Wernicke aphasia as confusion or psychosis: fluent nonsense with poor comprehension in a patient with no weakness is a left temporal stroke until proven otherwise.',
      'Calling dysarthria aphasia: dysarthria spares language; written language and comprehension are normal.',
      'Missing a midline cerebellar stroke: limb tests are normal; test the gait.',
      'Placing pure motor hemiparesis in the cortex: equal face, arm and leg weakness without cortical signs is capsular or pontine.',
    ],
  },
];

/* ═════════════════════════════════════════ Questions */
const questions: Question[] = [
  /* ───────── localization */
  {
    id: 'localization-1', topic: 'localization',
    stem: 'A 66-year-old right-handed man suddenly cannot get his words out. He speaks in halting two-word phrases, follows three-step commands, but cannot repeat "no ifs, ands or buts". His right face and arm are weak; the leg is nearly normal. Where is the lesion?',
    choices: ['Left internal capsule, posterior limb', 'Left inferior frontal gyrus (MCA superior division)', 'Right parietal lobe', 'Left thalamus', 'Left posterior superior temporal gyrus'],
    answer: 1,
    why: 'Nonfluent speech with preserved comprehension and impaired repetition is Broca aphasia, and face-arm > leg weakness fits the lateral motor strip of the superior MCA division. A capsular lacune gives equal face-arm-leg weakness without aphasia; the posterior superior temporal gyrus causes fluent Wernicke aphasia with poor comprehension.',
    src: ['lc-msd-aphasia'],
  },
  {
    id: 'localization-2', topic: 'localization',
    stem: 'A 59-year-old woman with long-standing hypertension wakes with weakness of the left face, arm and leg, all graded 3/5. Sensation, language, attention and visual fields are normal. Which site best explains this?',
    choices: ['Right MCA cortex', 'Right thalamus', 'Right lateral medulla', 'Right internal capsule, posterior limb', 'Right cerebellar hemisphere'],
    answer: 3,
    why: 'Equal face, arm and leg weakness without cortical or sensory signs is pure motor hemiparesis from a lacune in the posterior limb of the internal capsule (or basis pontis), where all motor fibres for half the body converge. A cortical MCA lesion spares the leg relatively and adds cortical signs; the thalamus gives sensory loss; the lateral medulla causes no weakness.',
    src: ['lc-litfl-brainstem', 'lc-lees2019'],
  },
  {
    id: 'localization-3', topic: 'localization',
    stem: 'A 71-year-old man has a drooping left eyelid, a left eye that rests down and out with a dilated pupil, and weakness of the right arm and leg with an extensor right plantar. Where is the lesion?',
    choices: ['Left midbrain (cerebral peduncle)', 'Right midbrain', 'Left pons', 'Left cavernous sinus', 'Right internal capsule'],
    answer: 0,
    why: 'Ipsilateral CN III palsy with contralateral hemiparesis is Weber syndrome: the CN III fascicle passes through the cerebral peduncle beside the corticospinal tract before it crosses. A cavernous sinus lesion would add CN IV, V1 and VI signs without hemiparesis; a right-sided lesion could not explain a left CN III palsy.',
    src: ['lc-litfl-brainstem'],
  },
  {
    id: 'localization-4', topic: 'localization',
    stem: 'A 44-year-old woman develops vertigo, hiccups and a hoarse voice after neck pain. Exam: left ptosis and miosis, left limb ataxia, loss of pinprick on the left face and the right arm, trunk and leg. Power is normal. Where is the lesion?',
    choices: ['Right lateral pons', 'Left medial medulla', 'Left thalamus', 'Right lateral medulla', 'Left lateral medulla'],
    answer: 4,
    why: 'Ipsilateral face and contralateral body pain/temperature loss, ipsilateral Horner and ataxia, and hoarseness without weakness is lateral medullary (Wallenberg) syndrome, often from vertebral dissection in a younger patient. The medial medulla gives hemiparesis and tongue weakness; a right-sided lesion would put the facial loss and Horner on the right.',
    src: ['lc-litfl-brainstem', 'lc-davagnanam2013'],
  },
  {
    id: 'localization-5', topic: 'localization',
    stem: 'A 63-year-old man speaks fluently and follows commands but makes many sound errors that he keeps correcting. He cannot repeat a short sentence. Naming is mildly impaired. What is the aphasia?',
    choices: ['Wernicke aphasia', 'Transcortical sensory aphasia', 'Conduction aphasia', 'Anomic aphasia', 'Broca aphasia'],
    answer: 2,
    why: 'Fluent speech, good comprehension and disproportionately poor repetition with phonemic paraphasias define conduction aphasia (lesion near the supramarginal gyrus/arcuate region). Wernicke and transcortical sensory aphasias have poor comprehension; anomic aphasia keeps repetition; Broca aphasia is nonfluent.',
    src: ['lc-msd-aphasia'],
  },
  {
    id: 'localization-6', topic: 'localization',
    stem: 'An ankle reflex appears only when the patient clenches the hands together and pulls (Jendrassik manoeuvre). How is it graded on the NINDS myotatic reflex scale?',
    choices: ['Grade 0', 'Grade 2', 'Grade 3', 'Grade 1', 'Grade 4'],
    answer: 3,
    why: 'NINDS grade 1 is a small, less than normal reflex, including a trace response or one present only with reinforcement. Grade 0 means absent even with reinforcement; grades 2 and 3 are the lower and upper halves of normal; grade 4 is enhanced and includes clonus.',
    src: ['lc-ninds1993', 'lc-mjms2021', 'lc-lees2019'],
  },
  {
    id: 'localization-7', topic: 'localization',
    stem: 'A 68-year-old woman has new weakness of the left leg (MRC 2) with a mildly weak left shoulder, normal left hand and face, apathy and urinary incontinence. Which artery is most likely occluded?',
    choices: ['Left middle cerebral artery', 'Right posterior cerebral artery', 'Right anterior cerebral artery', 'Basilar artery', 'Left anterior cerebral artery'],
    answer: 2,
    why: 'The leg and foot area lies on the medial surface of the hemisphere in ACA territory; abulia and incontinence come from medial frontal involvement. The weakness is on the left, so the lesion is in the right hemisphere. MCA lesions weaken face and arm more than leg; PCA lesions cause visual field loss rather than leg weakness.',
    src: ['lc-msd-aphasia', 'lc-lees2019'],
  },
  {
    id: 'localization-8', topic: 'localization',
    stem: 'A 57-year-old man has right-hand intention tremor, overshoots on right finger-nose testing and has slow alternating movements of the right hand. Power, sensation and reflexes are normal. Where is the lesion?',
    choices: ['Right cerebellar hemisphere', 'Left cerebellar hemisphere', 'Cerebellar vermis', 'Left thalamus', 'Right basal ganglia'],
    answer: 0,
    why: 'Limb ataxia without weakness is cerebellar, and cerebellar hemisphere signs are ipsilateral because the pathway crosses twice. A left hemisphere lesion would cause left-sided ataxia; the vermis causes truncal and gait ataxia with normal limb tests; basal ganglia lesions cause rest tremor or chorea rather than dysmetria.',
    src: ['lc-kattah2009', 'lc-litfl-brainstem'],
  },
  {
    id: 'localization-9', topic: 'localization',
    stem: 'A 61-year-old man has 8 months of progressive weakness. He has wasting and fasciculations in both hands and the tongue, brisk biceps and knee reflexes, and extensor plantars. Sensation is normal everywhere. Which level is affected?',
    choices: ['Cervical cord compression at C5', 'Upper and lower motor neurons', 'Peripheral nerves (polyneuropathy)', 'Neuromuscular junction', 'Muscle'],
    answer: 1,
    why: 'Mixed UMN signs (brisk reflexes, extensor plantars) and LMN signs (wasting, fasciculations) across bulbar and limb regions with normal sensation is the pattern of motor neuron disease (ALS). Cervical myelopathy can mix signs but should not cause tongue fasciculations; polyneuropathy reduces reflexes and affects sensation.',
    src: ['lc-lees2019', 'lc-statpearls-clonus'],
  },
  {
    id: 'localization-10', topic: 'localization',
    stem: 'A 5-year-old boy has trouble climbing stairs. To stand from the floor he pushes his hands up his thighs. His calves look bulky. Sensation and reflexes are normal and there are no fasciculations. Which level best explains this?',
    choices: ['Anterior horn cells', 'Lumbar roots', 'Spinal cord', 'Neuromuscular junction', 'Muscle'],
    answer: 4,
    why: 'Symmetric proximal weakness with a Gowers sign, calf enlargement and normal sensation and reflexes points to muscle (Duchenne dystrophy is the classic cause in a boy). Anterior horn disease (SMA) gives fasciculations and areflexia; cord or root lesions cause sensory or reflex changes; NMJ disease fluctuates and typically involves ocular muscles.',
    src: ['lc-lees2019'],
  },
];

/* ═════════════════════════════════════════ Flashcards */
const flashcards: Flashcard[] = [
  fc('localization', 1, 'UMN signs', 'Pyramidal weakness, spasticity, brisk reflexes, clonus, extensor plantar, Hoffmann; little wasting.'),
  fc('localization', 2, 'LMN signs', 'Weakness in a root/nerve pattern, flaccid tone, reduced reflexes, early wasting, fasciculations.'),
  fc('localization', 3, 'Pyramidal pattern of weakness', 'Arm extensors and leg flexors weakest; fine finger movements lost first.'),
  fc('localization', 4, 'NINDS reflex scale', '0 absent; 1 small/trace or only with reinforcement; 2 lower half of normal; 3 upper half of normal; 4 enhanced, includes clonus.'),
  fc('localization', 5, 'Reflex roots', 'Biceps C5-C6; brachioradialis C6; triceps C7 (C7-C8); patellar L3-L4; Achilles S1.'),
  fc('localization', 6, 'MRC grade 3 vs 4', '3: moves against gravity but not resistance. 4: against moderate resistance.'),
  fc('localization', 7, 'Weber syndrome', 'Midbrain: ipsilateral CN III palsy + contralateral hemiparesis.'),
  fc('localization', 8, 'Wallenberg (lateral medullary) syndrome', 'Ipsilateral face pain/temperature loss, Horner, ataxia, dysphagia, hoarseness, vertigo; contralateral body pain/temperature loss; no weakness.'),
  fc('localization', 9, 'Repetition preserved in which aphasias?', 'Transcortical motor, transcortical sensory, mixed transcortical, anomic.'),
  fc('localization', 10, 'Conduction aphasia', 'Fluent, comprehension good, repetition poor; lesion near the supramarginal gyrus/arcuate region.'),
  fc('localization', 11, 'ACA vs MCA weakness', 'ACA: leg > arm (medial strip). MCA: face and arm > leg (lateral strip).'),
  fc('localization', 12, 'Why are cerebellar signs ipsilateral?', 'Cerebellar output crosses, then the corticospinal tract crosses back: double crossing.'),
  fc('localization', 13, 'Gerstmann syndrome', 'Dominant angular gyrus: agraphia, acalculia, finger agnosia, left-right disorientation.'),
  fc('localization', 14, 'Pure sensory stroke', 'Thalamus (VPL/VPM): all modalities lost over the opposite face, arm and leg.'),
];

/* ═════════════════════════════════════════ Cases */
const cases: CaseFile[] = [
  {
    id: 'case-localization-1', topic: 'localization', title: 'Words that will not come', setting: 'Emergency department, adult',
    steps: [
      {
        prompt: 'A 70-year-old right-handed woman was found by her husband unable to speak properly 40 minutes ago. What is your first localizing question?',
        data: [{ label: 'Speech', value: 'Halting, effortful, 1-2 words', flag: 'low' }, { label: 'Follows commands', value: '3-step: yes' }, { label: 'Right arm drift', value: 'Present', flag: 'high' }],
        choices: [
          { text: 'Is this aphasia or dysarthria?', correct: true, feedback: 'Aphasia (language) localizes to the dominant cortex; dysarthria (articulation) can come from anywhere in the motor speech system. Her word-finding and phrase length show language is affected.' },
          { text: 'Is the cerebellum involved?', feedback: 'Cerebellar dysarthria is slurred and scanning but language is intact; this is not the first question here.' },
          { text: 'Is the problem psychiatric?', feedback: 'Sudden language loss is a stroke until proven otherwise.' },
        ],
      },
      {
        prompt: 'She cannot repeat a short sentence. Writing is equally sparse. Classify the aphasia.',
        choices: [
          { text: 'Transcortical motor aphasia', feedback: 'Transcortical aphasias preserve repetition; hers is impaired.' },
          { text: 'Broca aphasia', correct: true, feedback: 'Nonfluent, comprehension preserved, repetition impaired: Broca aphasia, left inferior frontal gyrus.' },
          { text: 'Global aphasia', feedback: 'Global aphasia also destroys comprehension; she follows 3-step commands.' },
        ],
      },
      {
        prompt: 'Her face and arm are weaker than her leg. Which territory?',
        data: [{ label: 'Right face', value: 'Lower face droop', flag: 'high' }, { label: 'Right arm', value: 'MRC 3', flag: 'low' }, { label: 'Right leg', value: 'MRC 4+' }],
        choices: [
          { text: 'Left ACA', feedback: 'ACA weakens the leg more than the arm.' },
          { text: 'Left lenticulostriate (lacune)', feedback: 'A lacune would not cause aphasia and gives equal face-arm-leg weakness.' },
          { text: 'Left MCA, superior division', correct: true, feedback: 'Face and hand areas and Broca area all lie in the superior division of the left MCA.' },
        ],
      },
      {
        prompt: 'Why does her forehead move normally while her lower face droops?',
        choices: [
          { text: 'The upper face receives cortical input from both hemispheres', correct: true, feedback: 'The facial nucleus neurons for the forehead receive bilateral corticobulbar input, so a UMN lesion spares the forehead.' },
          { text: 'The facial nerve is partly damaged', feedback: 'A facial nerve (LMN) lesion weakens the whole half of the face, forehead included.' },
          { text: 'The forehead is supplied by CN V', feedback: 'CN V is sensory to the forehead; frontalis is moved by CN VII.' },
        ],
      },
    ],
    takeaway: 'Aphasia + face-arm > leg weakness = dominant MCA cortex. Test fluency, comprehension, repetition and naming; the forehead-sparing facial droop confirms a UMN (central) lesion.',
    src: ['lc-msd-aphasia', 'lc-lees2019'],
  },
  {
    id: 'case-localization-2', topic: 'localization', title: 'Vertigo, hiccups and a hoarse voice', setting: 'Urgent care, young adult',
    steps: [
      {
        prompt: 'A 39-year-old man had sudden vertigo and vomiting 6 hours after a neck massage. He sways to the right when he walks. What makes you worry about a central cause?',
        data: [{ label: 'Voice', value: 'Hoarse' }, { label: 'Right pupil', value: 'Smaller, mild ptosis', flag: 'low' }, { label: 'Pinprick', value: 'Reduced right face, left body', flag: 'low' }],
        choices: [
          { text: 'Nothing: vertigo with vomiting is usually peripheral', feedback: 'He has crossed sensory loss, Horner and hoarseness: these are brainstem signs.' },
          { text: 'Crossed sensory loss plus Horner and hoarseness', correct: true, feedback: 'Face on one side and body on the other: only the brainstem places these pathways side by side.' },
          { text: 'His age', feedback: 'Young age does not exclude stroke; dissection is a common cause in this age group.' },
        ],
      },
      {
        prompt: 'Localize the lesion.',
        choices: [
          { text: 'Left lateral medulla', feedback: 'The facial loss and Horner are on the right, so the lesion is on the right.' },
          { text: 'Right lateral pons', feedback: 'Lateral pontine (AICA) stroke adds facial weakness and hearing loss rather than hoarseness.' },
          { text: 'Right lateral medulla', correct: true, feedback: 'Ipsilateral (right) face pain loss, Horner, ataxia and hoarseness with contralateral body pain loss: right lateral medullary syndrome.' },
        ],
      },
      {
        prompt: 'Why is his right arm and leg power normal?',
        choices: [
          { text: 'The corticospinal tract runs in the medial (pyramid) medulla', correct: true, feedback: 'Lateral medullary infarcts spare the pyramids; medial medullary infarcts cause hemiparesis.' },
          { text: 'The cerebellum compensates', feedback: 'The cerebellum does not compensate for corticospinal damage.' },
          { text: 'Weakness appears only after 24 hours', feedback: 'Weakness from pyramidal infarction is immediate.' },
        ],
      },
      {
        prompt: 'He has neck pain and a painful Horner syndrome. What imaging now?',
        choices: [
          { text: 'Non-contrast CT head only', feedback: 'CT is insensitive for posterior fossa infarction and does not show the vessels.' },
          { text: 'MRI brain and CT or MR angiography of the neck vessels today', correct: true, feedback: 'A painful Horner is a dissection until proven otherwise: image the vessels the same day, and MRI shows the infarct.' },
          { text: 'Outpatient MRI next week', feedback: 'Dissection with stroke needs same-day vascular imaging.' },
        ],
      },
    ],
    takeaway: 'Crossed sensory signs + Horner + hoarseness = lateral medulla on the side of the facial signs. Painful Horner in a young patient: vertebral or carotid dissection until proven otherwise.',
    src: ['lc-litfl-brainstem', 'lc-davagnanam2013'],
  },
];

const notConfirmed: string[] = [
  'Standard neuroanatomy statements (where tracts cross, cerebellar double crossing, Millard-Gubler and medial medullary details, Gerstmann syndrome, lacunar syndromes, thalamic relay nuclei, basal ganglia signs, FEF versus PPRF gaze deviation) were taken from textbook knowledge and a secondary educational source (LITFL), not a primary paper.',
  'Tongue deviation toward the side of a CN XII lesion is standard teaching; the LITFL page read for brainstem syndromes words it differently.',
  'Extensor plantar responses being normal in infants, Gowers sign and floppy-infant patterns are standard pediatric teaching, not re-read in a primary source here.',
  'The NINDS reflex scale (Hallett 1993) has no abstract; grade wording was read in a 2021 comparison table. Reflex root levels come from a BMJ teaching article (author manuscript) and StatPearls.',
  'Aphasia classification was read in a secondary table (MSD Manual); mixed transcortical aphasia was not in that table and is from memory.',
  'The localizer finding weights are a teaching heuristic written for this app, not a validated score.',
];

export const DOMAIN: Domain = { sources, topics, questions, flashcards, cases, notConfirmed };
