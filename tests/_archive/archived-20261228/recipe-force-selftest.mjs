export const VER = 'tests/_archive/archived-20261228/recipe-force-selftest.mjs V1.0.0';
import { selftestRecipeForce } from './9005rule-recipes.js';
const ok = selftestRecipeForce();
process.exit(ok ? 0 : 1);
