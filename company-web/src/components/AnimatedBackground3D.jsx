import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export default function AnimatedBackground3D() {
  const containerRef = useRef(null);
  const animationIdRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;

    try {
      // Scene setup
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0a1e3a);

      const width = containerRef.current.clientWidth || window.innerWidth;
      const height = containerRef.current.clientHeight || window.innerHeight;

      const camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
      camera.position.z = 6;

      const renderer = new THREE.WebGLRenderer({ 
        antialias: true, 
        alpha: false,
        powerPreference: 'high-performance'
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;
      renderer.domElement.style.display = 'block';
      containerRef.current.appendChild(renderer.domElement);

      // Create animated spheres
      const spheres = [];
      const colors = [0x0066ff, 0x00aaff, 0x0088ff, 0x00ccff, 0x0055ff];
      
      for (let i = 0; i < 5; i++) {
        const size = Math.random() * 0.5 + 0.3;
        const geometry = new THREE.SphereGeometry(size, 24, 24);
        
        const material = new THREE.MeshStandardMaterial({
          color: colors[i % colors.length],
          metalness: 0.6,
          roughness: 0.3,
          emissive: colors[i % colors.length],
          emissiveIntensity: 0.4,
        });

        const sphere = new THREE.Mesh(geometry, material);
        sphere.castShadow = true;
        sphere.receiveShadow = true;
        
        sphere.position.x = (Math.random() - 0.5) * 12;
        sphere.position.y = (Math.random() - 0.5) * 12;
        sphere.position.z = (Math.random() - 0.5) * 8 - 4;
        
        sphere.userData.velocity = {
          x: (Math.random() - 0.5) * 0.015,
          y: (Math.random() - 0.5) * 0.015,
          z: (Math.random() - 0.5) * 0.01,
        };
        sphere.userData.rotationSpeed = {
          x: (Math.random() - 0.5) * 0.006,
          y: (Math.random() - 0.5) * 0.006,
          z: (Math.random() - 0.5) * 0.006,
        };
        
        scene.add(sphere);
        spheres.push(sphere);
      }

      // Lighting
      const mainLight = new THREE.PointLight(0x0099ff, 1.2);
      mainLight.position.set(6, 6, 6);
      mainLight.castShadow = true;
      scene.add(mainLight);

      const fillLight = new THREE.PointLight(0xff0066, 0.6);
      fillLight.position.set(-6, -6, 6);
      scene.add(fillLight);

      const ambientLight = new THREE.AmbientLight(0xffffff, 0.25);
      scene.add(ambientLight);

      // Animation loop
      let time = 0;

      const animate = () => {
        animationIdRef.current = requestAnimationFrame(animate);
        time += 0.016;

        spheres.forEach((sphere, index) => {
          sphere.position.x += sphere.userData.velocity.x + Math.sin(time * 0.5 + index) * 0.0015;
          sphere.position.y += sphere.userData.velocity.y + Math.cos(time * 0.4 + index) * 0.0015;
          sphere.position.z += sphere.userData.velocity.z;

          if (sphere.position.x > 6 || sphere.position.x < -6) sphere.userData.velocity.x *= -1;
          if (sphere.position.y > 6 || sphere.position.y < -6) sphere.userData.velocity.y *= -1;
          if (sphere.position.z > 1 || sphere.position.z < -6) sphere.userData.velocity.z *= -1;

          sphere.rotation.x += sphere.userData.rotationSpeed.x;
          sphere.rotation.y += sphere.userData.rotationSpeed.y;
          sphere.rotation.z += sphere.userData.rotationSpeed.z;

          const pulse = Math.sin(time * 1.5 + index) * 0.15 + 1;
          sphere.scale.set(pulse, pulse, pulse);
        });

        mainLight.position.x = Math.cos(time * 0.25) * 8;
        mainLight.position.y = Math.sin(time * 0.15) * 8;

        renderer.render(scene, camera);
      };
      animate();

      // Handle window resize
      const handleResize = () => {
        const newWidth = window.innerWidth;
        const newHeight = window.innerHeight;
        
        camera.aspect = newWidth / newHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(newWidth, newHeight);
      };

      window.addEventListener('resize', handleResize);

      // Cleanup
      return () => {
        window.removeEventListener('resize', handleResize);
        if (animationIdRef.current) {
          cancelAnimationFrame(animationIdRef.current);
        }
        if (containerRef.current && renderer.domElement.parentNode === containerRef.current) {
          containerRef.current.removeChild(renderer.domElement);
        }
        renderer.dispose();
        spheres.forEach(sphere => {
          sphere.geometry.dispose();
          sphere.material.dispose();
        });
      };
    } catch (error) {
      console.error('3D Background Error:', error);
    }
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        zIndex: -1,
        pointerEvents: 'none',
      }}
    />
  );
}
