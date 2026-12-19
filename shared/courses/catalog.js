// 传统关卡目录。布局是写死的一条路，不按种子重抽。
export const COURSE_WORLDS = Object.freeze([
  Object.freeze({ id: 'forest', name: '梦幻森林', themeId: 'forest', landmark: 'forest', color: '#347d73', backdrop: 'landscape-forest', blurb: '跳起来抓住绿藤，再跳一次到对岸', coin: 'mushroom', enemy: 'jelly', skin: 'root', hazard: 'thorns' }),
  Object.freeze({ id: 'cave', name: '地下洞穴', themeId: 'desert', landmark: 'desert', color: '#aa6540', backdrop: 'landscape-desert', blurb: '跳进金沙，冲出来再借光跳', coin: 'star', enemy: 'wool', skin: 'rock', hazard: 'thorns' }),
  Object.freeze({ id: 'mushroom', name: '蘑菇王国', themeId: 'meadow', landmark: 'rainbow', color: '#8a8d35', backdrop: 'level-meadow', blurb: '踩中间向上弹，踩伞边斜着飞', coin: 'mushroom', enemy: 'mushroom', skin: 'bank', hazard: 'thorns' }),
  Object.freeze({ id: 'snow', name: '冰雪山脉', themeId: 'snow', landmark: 'snow', color: '#7376bb', backdrop: 'level-snow', blurb: '顺坡起跳，按住滑翔，松开落上彩旗绳', coin: 'snowflake', enemy: 'jelly', skin: 'ice', hazard: 'thorns' }),
  Object.freeze({ id: 'sky', name: '天空岛屿', themeId: 'cartoon', landmark: 'cartoon', color: '#b4556c', backdrop: 'level-cartoon', blurb: '下落时按住跳跃，展开滑翔翼', coin: 'balloon', enemy: 'puff', skin: 'cloud', hazard: 'thorns' }),
  Object.freeze({ id: 'castle', name: '水晶城堡', themeId: 'sweet', landmark: 'sweet', color: '#4f8eaa', backdrop: 'landscape-sweet', blurb: '踩鼓顶响金钟，跟着亮键跳', coin: 'icecream', enemy: 'jelly', skin: 'cookie', hazard: 'steam' }),
]);

// 九颗地图针进哪个世界。草原并进森林，海边并进天空，小镇并进城堡。
export const LANDMARK_COURSE = Object.freeze({
  forest: 'forest',
  meadow: 'forest',
  desert: 'cave',
  rainbow: 'mushroom',
  snow: 'snow',
  beach: 'sky',
  cartoon: 'sky',
  sweet: 'castle',
  family: 'castle',
});

function stageFor(world) {
  const order = COURSE_WORLDS.findIndex(item => item.id === world.id);
  return Object.freeze({
    id: `course-${world.id}`,
    structure: 'course',
    courseWorld: world.id,
    themeId: world.themeId,
    landmark: world.landmark,
    worldIndex: order,
    chapter: 0,
    chapterName: world.name,
    name: world.name,
    subtitle: world.blurb,
    story: world.blurb,
    image: world.backdrop,
    color: world.color,
    bonus: 160,
    index: order,
    requiredFlowers: 0,
    platforms: 8,
  });
}

export const COURSE_LEVELS = Object.freeze(COURSE_WORLDS.map(stageFor));

// 先前每个世界拆成 6 关时记下的成绩。不能再开那一局，成绩本仍能认出名字。
export function findRetiredCourse(id) {
  const match = /^course-(forest|cave|mushroom|snow|sky|castle)-([1-6])$/.exec(id || '');
  if (!match) return null;
  const world = COURSE_WORLDS.find(item => item.id === match[1]);
  if (!world) return null;
  return Object.freeze({
    id, name: world.name, structure: 'retired', themeId: world.themeId,
    color: world.color, image: world.backdrop, chapterName: `第 ${match[2]} 关`,
    bonus: 0, platforms: 0,
  });
}

const BY_ID = new Map(COURSE_LEVELS.map(stage => [stage.id, stage]));

export function findCourse(id) { return BY_ID.get(id) || null; }

export function courseWorld(id) { return COURSE_WORLDS.find(world => world.id === id) || null; }

export function levelsForWorld(worldId) { return COURSE_LEVELS.filter(stage => stage.courseWorld === worldId); }

export function courseForLandmark(landmarkId) {
  const world = courseWorld(LANDMARK_COURSE[landmarkId]);
  if (!world) return null;
  return { ...world, levels: levelsForWorld(world.id) };
}

export function firstCourseStage() { return COURSE_LEVELS[0]; }

export function isLastCourseStage(stage) {
  return !!stage && stage.structure === 'course' && stage.id === COURSE_LEVELS.at(-1).id;
}

export function nextCourseStage(stage) {
  const index = COURSE_LEVELS.findIndex(item => item.id === stage?.id);
  if (index < 0) return firstCourseStage();
  return COURSE_LEVELS[index + 1] || COURSE_LEVELS[0];
}

export function saveMatchesLandmark(stage, landmarkId) {
  if (!stage) return false;
  if (stage.structure === 'course') return stage.courseWorld === LANDMARK_COURSE[landmarkId];
  return stage.themeId === landmarkId;
}
