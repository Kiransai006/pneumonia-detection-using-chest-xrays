// CI pipeline: checkout -> build & test -> SonarQube -> Docker build -> Trivy -> push to Amazon ECR
// Project: Flask API (Python) + React frontend. There is no Java/pom.xml, so pip/npm replace Maven.

pipeline {
    agent any

    parameters {
        string(name: 'AWS_ACCOUNT_ID', defaultValue: '123456789012', description: 'AWS account that owns the ECR repositories')
        string(name: 'AWS_REGION', defaultValue: 'eu-west-1', description: 'ECR region (eu-west-1 = Ireland)')
        booleanParam(name: 'FAIL_ON_CRITICAL', defaultValue: true, description: 'Fail the build if Trivy finds fixable CRITICAL vulnerabilities')
    }

    options {
        skipDefaultCheckout(true)
        disableConcurrentBuilds()
        timestamps()
        buildDiscarder(logRotator(numToKeepStr: '20'))
        timeout(time: 60, unit: 'MINUTES')
    }

    environment {
        ECR_REGISTRY  = "${params.AWS_ACCOUNT_ID}.dkr.ecr.${params.AWS_REGION}.amazonaws.com"
        BACKEND_REPO  = 'pneumonia-backend'
        FRONTEND_REPO = 'pneumonia-frontend'
        SCANNER_HOME  = tool 'sonar-scanner'      // Manage Jenkins > Tools > SonarQube Scanner installations
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm
                script {
                    def shortSha = sh(script: 'git rev-parse --short HEAD', returnStdout: true).trim()
                    env.IMAGE_TAG = "${env.BUILD_NUMBER}-${shortSha}"
                }
                echo "Image tag: ${env.IMAGE_TAG}"
            }
        }

        stage('Build & Test') {
            parallel {

                stage('Backend (Python)') {
                    agent {
                        docker {
                            image 'python:3.11-slim'
                            reuseNode true
                        }
                    }
                    steps {
                        sh '''
                            python -m venv /tmp/venv
                            . /tmp/venv/bin/activate
                            pip install --quiet flake8
                            python -m py_compile web_application/app.py
                            flake8 web_application/app.py --select=E9,F63,F7,F82 --show-source --statistics
                        '''
                    }
                }

                stage('Frontend (React)') {
                    agent {
                        docker {
                            image 'node:20-alpine'
                            args '-e HOME=/tmp'
                            reuseNode true
                        }
                    }
                    steps {
                        dir('web_application/frontend') {
                            sh '''
                                npm ci --no-audit --no-fund
                                CI=true npm test -- --watchAll=false --coverage
                                CI=true npm run build
                            '''
                        }
                    }
                }
            }
        }

        stage('SonarQube Analysis') {
            steps {
                withSonarQubeEnv('sonarqube') {          // Manage Jenkins > System > SonarQube servers
                    sh '${SCANNER_HOME}/bin/sonar-scanner -Dsonar.projectVersion=${IMAGE_TAG}'
                }
            }
        }

        stage('Quality Gate') {
            steps {
                timeout(time: 10, unit: 'MINUTES') {
                    waitForQualityGate abortPipeline: true    // needs the SonarQube -> Jenkins webhook
                }
            }
        }

        stage('Docker Build') {
            steps {
                sh '''
                    docker build -t ${ECR_REGISTRY}/${BACKEND_REPO}:${IMAGE_TAG} -f Dockerfile .
                    docker build -t ${ECR_REGISTRY}/${FRONTEND_REPO}:${IMAGE_TAG} web_application/frontend
                '''
            }
        }

        stage('Trivy Scan') {
            steps {
                // Full HIGH/CRITICAL report for each image, archived with the build
                sh '''
                    for REPO in ${BACKEND_REPO} ${FRONTEND_REPO}; do
                        trivy image --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed \
                            --timeout 15m --exit-code 0 --format table \
                            --output trivy-${REPO}.txt \
                            ${ECR_REGISTRY}/${REPO}:${IMAGE_TAG}
                    done
                '''
                script {
                    if (params.FAIL_ON_CRITICAL) {
                        // Gate: stop before pushing if any fixable CRITICAL CVE exists
                        sh '''
                            for REPO in ${BACKEND_REPO} ${FRONTEND_REPO}; do
                                trivy image --scanners vuln --severity CRITICAL --ignore-unfixed \
                                    --skip-db-update --timeout 15m --exit-code 1 \
                                    ${ECR_REGISTRY}/${REPO}:${IMAGE_TAG}
                            done
                        '''
                    }
                }
            }
        }

        stage('Push to ECR') {
            steps {
                // Remove this wrapper if Jenkins runs on EC2 with an IAM role that can push to ECR
                withCredentials([aws(credentialsId: 'aws-ecr-creds',
                                     accessKeyVariable: 'AWS_ACCESS_KEY_ID',
                                     secretKeyVariable: 'AWS_SECRET_ACCESS_KEY')]) {
                    sh '''
                        aws ecr get-login-password --region ${AWS_REGION} \
                            | docker login --username AWS --password-stdin ${ECR_REGISTRY}
                        docker push ${ECR_REGISTRY}/${BACKEND_REPO}:${IMAGE_TAG}
                        docker push ${ECR_REGISTRY}/${FRONTEND_REPO}:${IMAGE_TAG}
                    '''
                }
            }
        }
    }

    post {
        always {
            archiveArtifacts artifacts: 'trivy-*.txt', allowEmptyArchive: true
            sh '''
                docker logout ${ECR_REGISTRY} || true
                docker rmi ${ECR_REGISTRY}/${BACKEND_REPO}:${IMAGE_TAG} ${ECR_REGISTRY}/${FRONTEND_REPO}:${IMAGE_TAG} || true
            '''
            cleanWs()
        }
        success {
            echo "Pushed ${ECR_REGISTRY}/${BACKEND_REPO}:${IMAGE_TAG} and ${ECR_REGISTRY}/${FRONTEND_REPO}:${IMAGE_TAG}"
        }
    }
}
