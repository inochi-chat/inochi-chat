
const BONE_LABELS = {
  hips: "腰",
  spine: "背骨",
  chest: "胸",
  upperChest: "上胸",
  neck: "首",
  head: "頭",

  leftShoulder: "左肩",
  leftUpperArm: "左上腕",
  leftLowerArm: "左肘・前腕",
  leftHand: "左手首",

  rightShoulder: "右肩",
  rightUpperArm: "右上腕",
  rightLowerArm: "右肘・前腕",
  rightHand: "右手首",

  leftUpperLeg: "左太もも",
  leftLowerLeg: "左膝",
  leftFoot: "左足首",
  leftToes: "左足先",

  rightUpperLeg: "右太もも",
  rightLowerLeg: "右膝",
  rightFoot: "右足首",
  rightToes: "右足先"
};

export function createPoseEditor({
  poseEditButton,
  poseEditor,
  poseCloseButton,
  poseStatus
}) {
  const boneSelect =
    poseEditor.querySelector("#poseBoneSelect");

  const nameInput =
    poseEditor.querySelector("#poseCharacterName");

  const sliders = {
    x: poseEditor.querySelector("#poseX"),
    y: poseEditor.querySelector("#poseY"),
    z: poseEditor.querySelector("#poseZ")
  };

  const values = {
    x: poseEditor.querySelector("#poseXValue"),
    y: poseEditor.querySelector("#poseYValue"),
    z: poseEditor.querySelector("#poseZValue")
  };

  const saveButton =
    poseEditor.querySelector("#poseSaveButton");

  const loadButton =
    poseEditor.querySelector("#poseLoadButton");

  const resetButton =
    poseEditor.querySelector("#poseResetButton");

  const resetAllButton =
    poseEditor.querySelector("#poseResetAllButton");

  let vrm = null;
  let bones = {};
  let baseRotations = {};
  let offsets = {};

  function storageKey() {
    const name = nameInput.value.trim();

    return "inochi_pose_" +
      encodeURIComponent(name || "default");
  }

  function selectedBone() {
    return boneSelect.value;
  }

  function updateStatus(message) {
    poseStatus.textContent = message;
  }

  function updateControls() {
    const bone = selectedBone();
    const offset = offsets[bone];

    if (!offset) return;

    ["x", "y", "z"].forEach(axis => {
      sliders[axis].value = offset[axis];
      values[axis].textContent =
        offset[axis] + "°";
    });
  }

  function applyPose() {
    if (!vrm) return;

    Object.keys(bones).forEach(name => {
      const bone = bones[name];
      const base = baseRotations[name];
      const offset = offsets[name];

      if (!bone || !base || !offset) return;

      bone.rotation.set(
        base.x + offset.x * Math.PI / 180,
        base.y + offset.y * Math.PI / 180,
        base.z + offset.z * Math.PI / 180,
        "XYZ"
      );
    });
  }

  function setModel(newVrm) {
    vrm = newVrm;

    bones = {};
    baseRotations = {};
    offsets = {};

    boneSelect.innerHTML = "";

    if (!vrm) {
      boneSelect.disabled = true;
      updateStatus("VRMを読み込んでください。");
      return;
    }

    const humanoid = vrm.humanoid;

    Object.entries(BONE_LABELS).forEach(
      ([name, label]) => {
        const bone =
          humanoid?.getNormalizedBoneNode(name);

        if (!bone) return;

        bones[name] = bone;

        baseRotations[name] = {
          x: bone.rotation.x,
          y: bone.rotation.y,
          z: bone.rotation.z
        };

        offsets[name] = {
          x: 0,
          y: 0,
          z: 0
        };

        const option =
          document.createElement("option");

        option.value = name;
        option.textContent = label;

        boneSelect.appendChild(option);
      }
    );

    boneSelect.disabled =
      Object.keys(bones).length === 0;

    nameInput.value =
      vrm.meta?.name || "エス";

    if (!Object.keys(bones).length) {
      updateStatus("操作できるボーンが見つかりません。");
      return;
    }

    updateControls();
    updateStatus("ポーズを編集できます。");
  }

  function resetSelected() {
    const bone = selectedBone();

    if (!offsets[bone]) return;

    offsets[bone] = {
      x: 0,
      y: 0,
      z: 0
    };

    updateControls();
    applyPose();

    updateStatus("選択した部位をリセットしました。");
  }

  function resetAll() {
    Object.keys(offsets).forEach(name => {
      offsets[name] = {
        x: 0,
        y: 0,
        z: 0
      };
    });

    updateControls();
    applyPose();

    updateStatus("全身のポーズをリセットしました。");
  }

  function savePose() {
    if (!vrm) {
      updateStatus("先にVRMを読み込んでください。");
      return;
    }

    try {
      const data = {
        version: 1,
        character: nameInput.value.trim(),
        offsets
      };

      localStorage.setItem(
        storageKey(),
        JSON.stringify(data)
      );

      updateStatus("このキャラクターのポーズを保存しました。");
    } catch (error) {
      console.error(error);
      updateStatus("保存できませんでした。");
    }
  }

  function loadPose() {
    if (!vrm) {
      updateStatus("先にVRMを読み込んでください。");
      return;
    }

    try {
      const saved =
        localStorage.getItem(storageKey());

      if (!saved) {
        updateStatus("保存されたポーズはありません。");
        return;
      }

      const data = JSON.parse(saved);

      Object.keys(offsets).forEach(name => {
        if (!data.offsets?.[name]) return;

        ["x", "y", "z"].forEach(axis => {
          const value = Number(data.offsets[name][axis]);

          offsets[name][axis] =
            Number.isFinite(value) ? value : 0;
        });
      });

      updateControls();
      applyPose();

      updateStatus("保存したポーズを読み込みました。");
    } catch (error) {
      console.error(error);
      updateStatus("ポーズを読み込めませんでした。");
    }
  }

  poseEditButton.addEventListener("click", () => {
    poseEditor.classList.add("open");

    if (vrm) {
      updateStatus("ポーズを編集できます。");
    } else {
      updateStatus("先にVRMを読み込んでください。");
    }
  });

  poseCloseButton.addEventListener("click", () => {
    poseEditor.classList.remove("open");
  });

  boneSelect.addEventListener("change", updateControls);

  Object.keys(sliders).forEach(axis => {
    sliders[axis].addEventListener("input", () => {
      const bone = selectedBone();

      if (!offsets[bone]) return;

      offsets[bone][axis] =
        Number(sliders[axis].value);

      values[axis].textContent =
        offsets[bone][axis] + "°";

      applyPose();
    });
  });

  saveButton.addEventListener("click", savePose);
  loadButton.addEventListener("click", loadPose);
  resetButton.addEventListener("click", resetSelected);
  resetAllButton.addEventListener("click", resetAll);

  return {
    setModel,
    update: applyPose,
    resetAll
  };
}
