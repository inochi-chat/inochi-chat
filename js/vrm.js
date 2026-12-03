
export function initVRM({
  THREE,
  GLTFLoader,
  VRMLoaderPlugin,
  VRMUtils,
  characterArea,
  vrmCanvas,
  vrmLoadButton,
  vrmFileInput,
  pngButton,
  vrmStatus,
  vrmDeleteButton,
  poseEditButton,
  poseEditor,
  poseCloseButton,
  poseStatus,
  closeSettings
}) {
  let renderer = null;
  let scene = null;
  let camera = null;
  let vrm = null;
  let vrmLoader = null;
  let clock = null;

  // 呼吸アニメーション用
  let animationTime = 0;
  let breathBone = null;
  let breathBaseRotation = 0;
  let baseModelY = 0;

  function initVRMScene() {
    if (renderer) return;

    scene = new THREE.Scene();

    camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    camera.position.set(0, 1.35, 4.2);

    renderer = new THREE.WebGLRenderer({
      canvas: vrmCanvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance"
    });

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, 2)
    );

    renderer.setClearColor(0x000000, 0);

    const hemiLight = new THREE.HemisphereLight(
      0xffffff,
      0x888888,
      2.0
    );
    scene.add(hemiLight);

    const directionalLight = new THREE.DirectionalLight(
      0xffffff,
      2.0
    );
    directionalLight.position.set(1, 2, 3);
    scene.add(directionalLight);

    vrmLoader = new GLTFLoader();
    vrmLoader.register(parser =>
      new VRMLoaderPlugin(parser)
    );

    clock = new THREE.Clock();

    resizeVRM();
    animateVRM();
  }

  function resizeVRM() {
    if (!renderer || !camera) return;

    const width = vrmCanvas.clientWidth;
    const height = vrmCanvas.clientHeight;

    if (width <= 0 || height <= 0) return;

    renderer.setSize(width, height, false);

    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function animateVRM() {
    requestAnimationFrame(animateVRM);

    if (!renderer || !scene || !camera) return;

    const deltaTime = clock ? clock.getDelta() : 0;

    if (vrm) {
      vrm.update(deltaTime);

      animationTime += deltaTime;

      // 胸の骨をゆっくり動かして呼吸を表現
      if (breathBone) {
        breathBone.rotation.x =
          breathBaseRotation +
          Math.sin(animationTime * 2) * 0.012;
      } else {
        // 胸の骨が見つからない場合の代替動作
        vrm.scene.position.y =
          baseModelY +
          Math.sin(animationTime * 2) * 0.008;
      }
    }

    renderer.render(scene, camera);
  }

  function fitVRM(vrmInstance) {
    const box = new THREE.Box3().setFromObject(
      vrmInstance.scene
    );

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();

    box.getSize(size);
    box.getCenter(center);

    const height = Math.max(size.y, 0.1);

    vrmInstance.scene.position.x = -center.x;
    vrmInstance.scene.position.y = -box.min.y;

    const targetHeight = 2.7;
    const scale = targetHeight / height;

    vrmInstance.scene.scale.setScalar(scale);

    camera.position.set(0, 1.45, 6.5);
    camera.lookAt(0, 1.35, 0);
    camera.updateProjectionMatrix();
  }

  function setupBreathing(vrmInstance) {
    breathBone =
      vrmInstance.humanoid?.getNormalizedBoneNode("chest") ||
      vrmInstance.humanoid?.getNormalizedBoneNode("upperChest") ||
      null;

    breathBaseRotation = breathBone
      ? breathBone.rotation.x
      : 0;

    baseModelY = vrmInstance.scene.position.y;
    animationTime = 0;
    
    // 腕を自然に下ろすためのボーンを取得
    const humanoid = vrmInstance.humanoid;

    const leftUpperArm =
      humanoid?.getNormalizedBoneNode("leftUpperArm");

    const rightUpperArm =
      humanoid?.getNormalizedBoneNode("rightUpperArm");

    const leftLowerArm =
      humanoid?.getNormalizedBoneNode("leftLowerArm");

    const rightLowerArm =
      humanoid?.getNormalizedBoneNode("rightLowerArm");

    console.log("腕のボーン:", {
      leftUpperArm,
      rightUpperArm,
      leftLowerArm,
      rightLowerArm
    });
  }

  async function loadVRMFile(file) {
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".vrm")) {
      vrmStatus.textContent =
        "VRMファイルを選択してください。";
      return;
    }

    vrmStatus.textContent =
      "VRMを読み込んでいます…";

    try {
      initVRMScene();

      const arrayBuffer = await file.arrayBuffer();

      const gltf = await new Promise((resolve, reject) => {
        vrmLoader.parse(
          arrayBuffer,
          "",
          resolve,
          reject
        );
      });

      const newVrm = gltf.userData.vrm;

      if (!newVrm) {
        throw new Error("VRMモデルが見つかりません。");
      }

      if (vrm) {
        scene.remove(vrm.scene);
        VRMUtils.deepDispose(vrm.scene);
      }

      vrm = newVrm;

      try {
        VRMUtils.removeUnnecessaryVertices(vrm.scene);
        VRMUtils.removeUnnecessaryJoints(vrm.scene);
      } catch (error) {
        console.warn("VRM最適化をスキップしました:", error);
      }

      vrm.scene.traverse(object => {
        object.frustumCulled = false;
      });

      fitVRM(vrm);
      scene.add(vrm.scene);

      setupBreathing(vrm);

      characterArea.classList.add("vrm-mode");
      resizeVRM();

      vrmStatus.textContent =
        "VRMを読み込みました。";

      closeSettings();

      console.log("VRM: LOADED");

    } catch (error) {
      console.error("VRM読み込みエラー:", error);

      vrmStatus.textContent =
        "VRMの読み込みに失敗しました。";

      characterArea.classList.remove("vrm-mode");
    }
  }

    // ポーズ編集画面を開く
  poseEditButton.addEventListener("click", () => {
    poseEditor.classList.add("open");

    poseStatus.textContent = vrm
      ? "ポーズ編集の準備ができました。"
      : "先にVRMを読み込んでください。";
  });

  // ポーズ編集画面を閉じる
  poseCloseButton.addEventListener("click", () => {
    poseEditor.classList.remove("open");
  });
  
  window.addEventListener("resize", resizeVRM);

  vrmLoadButton.addEventListener("click", () => {
    vrmFileInput.value = "";
    vrmFileInput.click();
  });

  vrmFileInput.addEventListener("change", event => {
    const file = event.target.files?.[0];

    if (file) {
      loadVRMFile(file);
    }
  });

  pngButton.addEventListener("click", () => {
    characterArea.classList.remove("vrm-mode");

    vrmStatus.textContent =
      "PNG表示に戻しました。";
  });

  vrmDeleteButton.addEventListener("click", () => {
    if (!vrm) {
      vrmStatus.textContent =
        "読み込まれているモデルはありません。";
      return;
    }

    scene.remove(vrm.scene);

    try {
      VRMUtils.deepDispose(vrm.scene);
    } catch (error) {
      console.warn("モデルの解放に失敗しました:", error);
    }

    vrm = null;
    breathBone = null;

    characterArea.classList.remove("vrm-mode");

    vrmStatus.textContent =
      "モデルを消しました。";

    console.log("VRM: MODEL DELETED");
  });
}
