import { Dices, Lock, Plus, Unlock } from 'lucide-react';
import { useState } from 'react';
import {
  CharacterBuildSchema,
  CharacterFactory,
  CharacterRenderStyleSchema,
  CharacterSpeciesSchema,
  ModularHairStyleSchema,
  ROLE_PRESETS,
  listPartsBySlot,
  type CharacterBuild,
  type CharacterRenderStyle,
  type CharacterSpec,
  type CharacterSpecies,
  type ModularHairStyle,
  type RolePresetId,
} from '../../../characters';
import type { Character } from '../../../shared/schemas';
import { Button, ColorSwatchPicker, FormField, Input, Select, Slider } from '../../ui';

interface ModularCharacterCreatorProps {
  onAddCharacter: (character: Character) => void;
  onClose?: () => void;
}

const SKIN_SWATCHES = ['#FDE2C8', '#F8D4B4', '#F1C29B', '#E4B187', '#D99B6C', '#C68652'];
const HAIR_SWATCHES = ['#111827', '#27272A', '#3F2718', '#5C3A21', '#7C2D12', '#CBD5E1'];
const OUTFIT_SWATCHES = ['#2563EB', '#16A34A', '#DC2626', '#7C3AED', '#EA580C', '#0D9488', '#FACC15', '#1E293B'];

export function ModularCharacterCreator({ onAddCharacter, onClose }: ModularCharacterCreatorProps) {
  const [seed, setSeed] = useState<number>(2026);
  const [spec, setSpec] = useState<CharacterSpec>(() => CharacterFactory.fromPreset('student', 2026));
  const [locks, setLocks] = useState<Record<'species' | 'hair' | 'outfit' | 'accessories', boolean>>({
    species: false,
    hair: false,
    outfit: false,
    accessories: false,
  });

  const tops = listPartsBySlot('top');
  const bottoms = listPartsBySlot('bottom');
  const shoes = listPartsBySlot('shoes');
  const accessories = listPartsBySlot('accessory');

  const toggleLock = (key: keyof typeof locks) => {
    setLocks((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleRandomize = () => {
    const nextSeed = seed + 17;
    setSeed(nextSeed);
    const lockedFields: Partial<CharacterSpec> = {};
    if (locks.species) {
      lockedFields.species = spec.species;
      lockedFields.heightM = spec.heightM;
      lockedFields.build = spec.build;
    }
    if (locks.hair) lockedFields.hair = spec.hair;
    if (locks.outfit) lockedFields.outfit = spec.outfit;
    if (locks.accessories) lockedFields.accessories = spec.accessories;

    setSpec(
      CharacterFactory.fromSeed(nextSeed, {
        name: spec.name,
        style: spec.style,
        lockedFields,
      }),
    );
  };

  const handleApplyPreset = (presetId: RolePresetId) => {
    setSpec(CharacterFactory.fromPreset(presetId, seed));
  };

  const handleSaveToProject = () => {
    const legacyChar = CharacterFactory.toLegacyStudioCharacter({
      ...spec,
      id: `${spec.id}-${seed}`,
    });
    onAddCharacter(legacyChar);
    onClose?.();
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-700/60 bg-slate-900/80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            Trình tạo nhân vật 3D Modular (Seed & Vai trò)
          </h3>
          <p className="text-xs text-slate-400">
            Sinh nhân vật theo vai trò hoặc seed tất định, khóa từng bộ phận và lưu vào dàn diễn viên.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleRandomize}>
            <Dices className="h-4 w-4" />
            Ngẫu nhiên (Seed #{seed})
          </Button>
          <Button variant="primary" size="sm" onClick={handleSaveToProject}>
            <Plus className="h-4 w-4" />
            Lưu vào dự án
          </Button>
        </div>
      </div>

      {/* Role presets */}
      <div>
        <div className="mb-1.5 text-xs font-medium text-slate-300">Mẫu nhanh theo vai (10 vai trò)</div>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(ROLE_PRESETS) as RolePresetId[]).map((presetId) => (
            <button
              key={presetId}
              type="button"
              onClick={() => handleApplyPreset(presetId)}
              className="rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs text-slate-200 transition hover:border-sky-500/70 hover:text-white"
            >
              {ROLE_PRESETS[presetId].label.vi}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <FormField label="Tên nhân vật">
          <Input
            value={spec.name}
            onChange={(e) => setSpec((prev) => ({ ...prev, name: e.target.value }))}
          />
        </FormField>

        <FormField label="Phong cách dựng hình">
          <Select
            value={spec.style}
            onChange={(e) =>
              setSpec((prev) => ({
                ...prev,
                style: e.target.value as CharacterRenderStyle,
              }))
            }
            options={CharacterRenderStyleSchema.options.map((v) => ({
              value: v,
              label: v === 'toon3d' ? '3D Toon' : v === 'chibi' ? 'Chibi' : '2.5D Tối giản',
            }))}
          />
        </FormField>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-text">
              Nhóm tuổi / Loài ({spec.heightM.toFixed(2)} m)
            </span>
            <button
              type="button"
              onClick={() => toggleLock('species')}
              className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300"
            >
              {locks.species ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              {locks.species ? 'Đã khóa' : 'Khóa phần này'}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Select
              value={spec.species}
              onChange={(e) =>
                setSpec((prev) => ({ ...prev, species: e.target.value as CharacterSpecies }))
              }
              options={CharacterSpeciesSchema.options.map((v) => ({ value: v, label: v }))}
            />
            <Select
              value={spec.build}
              onChange={(e) =>
                setSpec((prev) => ({ ...prev, build: e.target.value as CharacterBuild }))
              }
              options={CharacterBuildSchema.options.map((v) => ({ value: v, label: v }))}
            />
          </div>
          <Slider
            label="Chiều cao"
            valueLabel={`${spec.heightM.toFixed(2)} m`}
            min={0.9}
            max={2.05}
            step={0.02}
            value={spec.heightM}
            onChange={(val) => setSpec((prev) => ({ ...prev, heightM: val }))}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-text">Tóc &amp; Màu da</span>
            <button
              type="button"
              onClick={() => toggleLock('hair')}
              className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300"
            >
              {locks.hair ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              {locks.hair ? 'Đã khóa' : 'Khóa phần này'}
            </button>
          </div>
          <Select
            value={spec.hair.style}
            onChange={(e) =>
              setSpec((prev) => ({
                ...prev,
                hair: { ...prev.hair, style: e.target.value as ModularHairStyle },
              }))
            }
            options={ModularHairStyleSchema.options.map((v) => ({ value: v, label: v }))}
          />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <ColorSwatchPicker
              label="Màu da"
              swatches={SKIN_SWATCHES}
              value={spec.skin.tone}
              onChange={(tone) => setSpec((prev) => ({ ...prev, skin: { tone } }))}
            />
            <ColorSwatchPicker
              label="Màu tóc"
              swatches={HAIR_SWATCHES}
              value={spec.hair.color}
              onChange={(color) => setSpec((prev) => ({ ...prev, hair: { ...prev.hair, color } }))}
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-text">Trang phục (Áo / Quần / Giày)</span>
            <button
              type="button"
              onClick={() => toggleLock('outfit')}
              className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300"
            >
              {locks.outfit ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              {locks.outfit ? 'Đã khóa' : 'Khóa phần này'}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <Select
              value={spec.outfit.top}
              onChange={(e) =>
                setSpec((prev) => ({ ...prev, outfit: { ...prev.outfit, top: e.target.value } }))
              }
              options={tops.map((p) => ({ value: p.id, label: p.label.vi }))}
            />
            <Select
              value={spec.outfit.bottom}
              onChange={(e) =>
                setSpec((prev) => ({ ...prev, outfit: { ...prev.outfit, bottom: e.target.value } }))
              }
              options={bottoms.map((p) => ({ value: p.id, label: p.label.vi }))}
            />
            <Select
              value={spec.outfit.shoes}
              onChange={(e) =>
                setSpec((prev) => ({ ...prev, outfit: { ...prev.outfit, shoes: e.target.value } }))
              }
              options={shoes.map((p) => ({ value: p.id, label: p.label.vi }))}
            />
          </div>
          <ColorSwatchPicker
            label="Màu chủ đạo trang phục"
            swatches={OUTFIT_SWATCHES}
            value={spec.outfit.palette[0]}
            onChange={(color) =>
              setSpec((prev) => ({
                ...prev,
                outfit: {
                  ...prev.outfit,
                  palette: [color, prev.outfit.palette[1] ?? '#1E293B', prev.outfit.palette[2] ?? '#F59E0B'],
                },
              }))
            }
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-text">Phụ kiện đặc trưng</span>
            <button
              type="button"
              onClick={() => toggleLock('accessories')}
              className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300"
            >
              {locks.accessories ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              {locks.accessories ? 'Đã khóa' : 'Khóa phần này'}
            </button>
          </div>
          <Select
            value={spec.accessories[0] ?? 'none'}
            onChange={(e) =>
              setSpec((prev) => ({
                ...prev,
                accessories: e.target.value === 'none' ? [] : [e.target.value],
              }))
            }
            options={[
              { value: 'none', label: 'Không phụ kiện' },
              ...accessories.map((p) => ({ value: p.id, label: p.label.vi })),
            ]}
          />
        </div>
      </div>
    </div>
  );
}
